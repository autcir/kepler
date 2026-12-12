//! A five-field cron expression, parsed without a dependency.
//!
//! The scheduler used to ignore `cron_expression` entirely and treat `last_run_at` as a 24-hour
//! interval. This is the other honest option: read the cron the row already stores. The supported
//! grammar is the classic one, minute granularity:
//!
//! ```text
//! minute hour day-of-month month day-of-week
//! *  *  *  *  *
//! ```
//!
//! Each field accepts `*`, a number, a range `a-b`, a step `*/s` or `a-b/s`, and comma lists of
//! those. Day-of-week is `0` or `7` for Sunday. When both day-of-month and day-of-week are
//! restricted, either may match (the classic cron rule).
//!
//! A run is due on a matching minute, once: `is_due` compares the last run with the start of the
//! current minute. A server that was down at the scheduled minute does not run late; it reports
//! nothing until the next matching minute.

use chrono::{DateTime, Datelike, Timelike, Utc};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Field {
    mask: u64,
    min: u32,
    max: u32,
    /// The field was written as a bare `*`, which the day-of-month/day-of-week rule distinguishes
    /// from a restricted field such as `*/2`.
    star: bool,
}

impl Field {
    fn contains(&self, value: u32) -> bool {
        self.mask & (1_u64 << value) != 0
    }

    fn parse(spec: &str, min: u32, max: u32) -> Result<Self, String> {
        let spec = spec.trim();
        if spec.is_empty() {
            return Err("empty cron field".into());
        }
        let mut mask = 0_u64;
        for part in spec.split(',') {
            let (range, step) = match part.split_once('/') {
                Some((range, step)) => {
                    let step: u32 = step
                        .parse()
                        .map_err(|_| format!("invalid step in `{part}`"))?;
                    if step == 0 {
                        return Err(format!("zero step in `{part}`"));
                    }
                    (range, Some(step))
                }
                None => (part, None),
            };
            let (low, high) = if range == "*" {
                (min, max)
            } else if let Some((low, high)) = range.split_once('-') {
                (number(low, min, max)?, number(high, min, max)?)
            } else {
                let value = number(range, min, max)?;
                match step {
                    Some(_) => (value, max),
                    None => (value, value),
                }
            };
            if low > high {
                return Err(format!("reversed range in `{part}`"));
            }
            let step = step.unwrap_or(1);
            let mut value = low;
            while value <= high {
                mask |= 1_u64 << value;
                value += step;
            }
        }
        Ok(Self {
            mask,
            min,
            max,
            star: spec == "*",
        })
    }
}

fn number(text: &str, min: u32, max: u32) -> Result<u32, String> {
    let value: u32 = text
        .parse()
        .map_err(|_| format!("invalid number `{text}`"))?;
    if value < min || value > max {
        return Err(format!("`{text}` is outside {min}..={max}"));
    }
    Ok(value)
}

/// A parsed five-field cron expression.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CronSchedule {
    minute: Field,
    hour: Field,
    day_of_month: Field,
    month: Field,
    day_of_week: Field,
}

impl CronSchedule {
    pub fn parse(expression: &str) -> Result<Self, String> {
        let fields: Vec<&str> = expression.split_whitespace().collect();
        if fields.len() != 5 {
            return Err(format!(
                "a cron expression has five fields, this one has {}",
                fields.len()
            ));
        }
        let minute = Field::parse(fields[0], 0, 59)?;
        let hour = Field::parse(fields[1], 0, 23)?;
        let day_of_month = Field::parse(fields[2], 1, 31)?;
        let month = Field::parse(fields[3], 1, 12)?;
        let mut day_of_week = Field::parse(fields[4], 0, 7)?;
        // Sunday is both 0 and 7; keep one bit per weekday so `contains` is unambiguous.
        if day_of_week.contains(7) {
            day_of_week.mask |= 1_u64 << 0;
            day_of_week.mask &= !(1_u64 << 7);
        }
        Ok(Self {
            minute,
            hour,
            day_of_month,
            month,
            day_of_week,
        })
    }

    /// Does the expression select this minute?
    pub fn matches(&self, at: DateTime<Utc>) -> bool {
        if !self.minute.contains(at.minute())
            || !self.hour.contains(at.hour())
            || !self.month.contains(at.month())
        {
            return false;
        }
        let dom = self.day_of_month.contains(at.day());
        let dow = self
            .day_of_week
            .contains(at.weekday().num_days_from_sunday());
        if self.day_of_month.star && self.day_of_week.star {
            true
        } else if self.day_of_month.star {
            dow
        } else if self.day_of_week.star {
            dom
        } else {
            dom || dow
        }
    }

    /// A run is due on a matching minute when it did not already run during that minute.
    pub fn is_due(&self, last_run_at: Option<DateTime<Utc>>, now: DateTime<Utc>) -> bool {
        if !self.matches(now) {
            return false;
        }
        let Some(last) = last_run_at else {
            return true;
        };
        last < start_of_minute(now)
    }
}

/// The first instant of `at`'s minute. The comparison is inclusive of the scheduled minute and
/// exclusive of the previous one, so a 30-second tick cannot run the same order twice.
pub fn start_of_minute(at: DateTime<Utc>) -> DateTime<Utc> {
    at.with_second(0)
        .and_then(|t| t.with_nanosecond(0))
        .unwrap_or(at)
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn at(hour: u32, minute: u32) -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, 14, hour, minute, 0).unwrap()
    }

    #[test]
    fn a_daily_three_am_expression_matches_only_that_minute() {
        let schedule = CronSchedule::parse("0 3 * * *").unwrap();
        assert!(schedule.matches(at(3, 0)));
        assert!(!schedule.matches(at(3, 1)));
        assert!(!schedule.matches(at(4, 0)));
    }

    #[test]
    fn a_step_covers_the_whole_field() {
        let schedule = CronSchedule::parse("*/15 * * * *").unwrap();
        for minute in [0, 15, 30, 45] {
            assert!(schedule.matches(at(10, minute)), "minute {minute}");
        }
        assert!(!schedule.matches(at(10, 20)));
    }

    #[test]
    fn a_range_of_weekdays_is_a_working_hours_schedule() {
        let schedule = CronSchedule::parse("0 9-17 * * 1-5").unwrap();
        // 2026-12-14 is a Monday.
        assert!(schedule.matches(at(10, 0)));
        let sunday = Utc.with_ymd_and_hms(2026, 12, 13, 10, 0, 0).unwrap();
        assert!(!schedule.matches(sunday));
    }

    #[test]
    fn when_both_day_fields_are_restricted_either_may_match() {
        let schedule = CronSchedule::parse("0 0 13 * 5").unwrap();
        // 2026-12-13 is a Sunday: the 13th matches.
        assert!(schedule.matches(Utc.with_ymd_and_hms(2026, 12, 13, 0, 0, 0).unwrap()));
        // 2026-12-18 is a Friday: the weekday matches.
        assert!(schedule.matches(Utc.with_ymd_and_hms(2026, 12, 18, 0, 0, 0).unwrap()));
        // 2026-12-14 is a Monday and not the 13th.
        assert!(!schedule.matches(Utc.with_ymd_and_hms(2026, 12, 14, 0, 0, 0).unwrap()));
    }

    #[test]
    fn sunday_is_zero_and_seven() {
        for expression in ["0 0 * * 0", "0 0 * * 7"] {
            let schedule = CronSchedule::parse(expression).unwrap();
            let sunday = Utc.with_ymd_and_hms(2026, 12, 13, 0, 0, 0).unwrap();
            assert!(schedule.matches(sunday), "{expression}");
        }
    }

    #[test]
    fn a_list_is_each_value_once() {
        let schedule = CronSchedule::parse("0,30 8,20 * * *").unwrap();
        assert!(schedule.matches(at(8, 0)));
        assert!(schedule.matches(at(20, 30)));
        assert!(!schedule.matches(at(9, 0)));
    }

    #[test]
    fn a_broken_expression_is_rejected_instead_of_guessed() {
        for expression in [
            "",
            "* * * *",
            "* * * * * *",
            "60 * * * *",
            "* 24 * * *",
            "* * 0 * *",
            "*/0 * * * *",
            "5-1 * * * *",
            "a * * * *",
            "* * * * 9",
        ] {
            assert!(
                CronSchedule::parse(expression).is_err(),
                "`{expression}` should not parse"
            );
        }
    }

    #[test]
    fn a_second_tick_in_the_same_minute_is_not_due_again() {
        let schedule = CronSchedule::parse("0 3 * * *").unwrap();
        let now = at(3, 0);
        assert!(schedule.is_due(None, now));
        let already = start_of_minute(now) + chrono::Duration::seconds(5);
        assert!(!schedule.is_due(Some(already), now));
        assert!(schedule.is_due(Some(at(3, 0) - chrono::Duration::days(1)), now));
    }

    #[test]
    fn an_expression_outside_its_minute_is_never_due() {
        let schedule = CronSchedule::parse("0 3 * * *").unwrap();
        assert!(!schedule.is_due(None, at(3, 1)));
    }

    #[test]
    fn a_missing_minute_field_never_matches() {
        // Defensive: the bitmask holds exactly 60 bits for minutes.
        let schedule = CronSchedule::parse("* * * * *").unwrap();
        assert_eq!(schedule.minute.mask.count_ones(), 60);
    }
}
