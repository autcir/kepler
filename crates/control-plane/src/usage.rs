//! What is left of the plans the agents run on, and the skills they open, on the machine of who set the server up.
//!
//! `KEPLER_USAGE` names a program that prints both. Kepler asks it when the Agents page is open and keeps nothing.
//! It names accounts, so the guard is the one of the terminals: the person who set the server up, from the page or
//! the app, never an agent.

use axum::{extract::State, http::HeaderMap, routing::get, Json, Router};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::{error::ApiError, state::AppState, terminals};

const MOST: usize = 40;
const LONGEST: usize = 120;

/// One window of a plan: five hours, a week.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ToSchema)]
pub struct PlanWindow {
    /// How many hours it lasts.
    pub hours: u32,
    /// What is left of it, from 0 to 100.
    pub left: f64,
    /// When it starts again, in seconds since 1970. None when it has not started.
    #[serde(default)]
    pub resets: Option<i64>,
}

/// One account the agents run on.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ToSchema)]
pub struct Plan {
    pub name: String,
    /// Whether it is the one to use now.
    #[serde(default)]
    pub next: bool,
    /// Whether what it says is old, because the account did not answer.
    #[serde(default)]
    pub late: bool,
    pub windows: Vec<PlanWindow>,
}

/// A skill and how often it was opened in the last seven days.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
pub struct SkillUse {
    pub name: String,
    pub times: u32,
}

#[derive(Debug, Default, PartialEq, Serialize, Deserialize, ToSchema)]
pub struct UsageResponse {
    pub plans: Vec<Plan>,
    pub skills: Vec<SkillUse>,
}

/// What the program prints, cut to what a page can show.
fn told(text: &str) -> Result<UsageResponse, ApiError> {
    let mut usage: UsageResponse = terminals::printed(text)?;
    let cut = |name: &mut String| *name = name.chars().take(LONGEST).collect();
    usage.plans.truncate(MOST);
    usage.skills.truncate(MOST);
    for plan in &mut usage.plans {
        cut(&mut plan.name);
        plan.windows.truncate(4);
        for window in &mut plan.windows {
            window.left = window.left.clamp(0.0, 100.0);
        }
    }
    for skill in &mut usage.skills {
        cut(&mut skill.name);
    }
    Ok(usage)
}

/// What is left of the plans and which skills are used.
#[utoipa::path(
    get,
    path = "/api/v1/usage",
    tag = "terminals",
    responses(
        (status = 200, description = "Plans and skills, both empty when there is nothing for who asks", body = UsageResponse),
        (status = 401, description = "Not signed in"),
        (status = 503, description = "The program that knows them does not answer"),
    ),
    security(("bearer_token" = []))
)]
pub async fn read_usage(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<UsageResponse>, ApiError> {
    Ok(Json(
        match terminals::for_the_owner(&state, &headers, "KEPLER_USAGE").await? {
            Some(program) => told(&terminals::run(&program, &[]).await?)?,
            None => UsageResponse::default(),
        },
    ))
}

pub fn router() -> Router<AppState> {
    Router::new().route("/api/v1/usage", get(read_usage))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_is_left_stays_between_nothing_and_everything() {
        let usage = told(
            r#"{"plans":[{"name":"One","next":true,"windows":[{"hours":5,"left":140,"resets":9},{"hours":168,"left":-3}]}],"skills":[{"name":"bake","times":2}]}"#,
        )
        .expect("read");
        let left: Vec<f64> = usage.plans[0].windows.iter().map(|w| w.left).collect();
        assert_eq!(left, [100.0, 0.0]);
        assert_eq!(usage.plans[0].windows[1].resets, None);
        assert_eq!(usage.skills[0].times, 2);
    }

    #[test]
    fn a_long_list_is_cut_and_another_shape_is_not_quoted() {
        let skill = format!(r#"{{"name":"{}","times":1}}"#, "x".repeat(LONGEST + 5));
        let many = vec![skill; MOST + 3].join(",");
        let usage = told(&format!(r#"{{"plans":[],"skills":[{many}]}}"#)).expect("read");
        assert_eq!(
            (usage.skills.len(), usage.skills[0].name.len()),
            (MOST, LONGEST)
        );
        let error = told(r#"{"plans":"an account"}"#).expect_err("refused");
        assert!(!error.message.contains("account"), "{}", error.message);
    }
}
