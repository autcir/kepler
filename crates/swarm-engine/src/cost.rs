//! What a run costs: the numbers a runtime reports, and a price table for the ones that do not.
//!
//! The engine never guesses tokens. It reads a usage object from the worker's own output: either a
//! `KEPLER_USAGE {json}` line, or the JSON result object that a CLI such as Claude Code prints as
//! its last line. When the runtime states a cost, that number wins. Otherwise the price table
//! turns its token counts into money. No tokens, no price: the cost stays unknown, never zero.

use std::path::Path;

use serde::{Deserialize, Serialize};

/// Token counts and cost a runtime reported about one process.
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct Usage {
    #[serde(default)]
    pub input_tokens: Option<u64>,
    #[serde(default)]
    pub output_tokens: Option<u64>,
    /// The cost the runtime itself reported, in US dollars.
    #[serde(default)]
    pub cost_usd: Option<f64>,
}

impl Usage {
    pub fn is_empty(&self) -> bool {
        self.input_tokens.is_none() && self.output_tokens.is_none() && self.cost_usd.is_none()
    }

    /// The cost the runtime reported, or the table's price for its token counts.
    pub fn cost_with(&self, table: &PriceTable, runtime: &str, model: &str) -> Option<f64> {
        self.cost_usd
            .or_else(|| table.cost(runtime, model, self.input_tokens?, self.output_tokens?))
    }
}

#[derive(Debug, Deserialize)]
struct RawUsage {
    input_tokens: Option<u64>,
    output_tokens: Option<u64>,
    cost_usd: Option<f64>,
    total_cost_usd: Option<f64>,
    usage: Option<RawTokens>,
}

impl RawUsage {
    fn into_usage(self) -> Usage {
        let (input_tokens, output_tokens) = match self.usage {
            Some(inner) => (
                self.input_tokens.or(inner.input_tokens),
                self.output_tokens.or(inner.output_tokens),
            ),
            None => (self.input_tokens, self.output_tokens),
        };
        Usage {
            input_tokens,
            output_tokens,
            cost_usd: self.cost_usd.or(self.total_cost_usd),
        }
    }
}

#[derive(Debug, Deserialize)]
struct RawTokens {
    input_tokens: Option<u64>,
    output_tokens: Option<u64>,
}

/// Finds the last line that carries usage. The runtime decides the shape: our own
/// `KEPLER_USAGE {json}` line, or a JSON object with `total_cost_usd` / `usage`.
pub fn parse_usage(output: &str) -> Option<Usage> {
    for line in output.lines().rev() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let json = line
            .strip_prefix("KEPLER_USAGE ")
            .map(str::trim)
            .unwrap_or(line);
        if !json.starts_with('{') {
            continue;
        }
        if let Ok(raw) = serde_json::from_str::<RawUsage>(json) {
            let usage = raw.into_usage();
            if !usage.is_empty() {
                return Some(usage);
            }
        }
    }
    None
}

/// One row of `config/prices.yaml`: US dollars per million tokens.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ModelPrice {
    /// The runtime id, or `*` for every runtime.
    pub runtime: String,
    /// The model id, or `*` for every model of that runtime.
    pub model: String,
    pub input_per_million: f64,
    pub output_per_million: f64,
}

/// The price list, as written by the owner. An empty table is valid: it means no price is known.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct PriceTable {
    #[serde(default)]
    pub prices: Vec<ModelPrice>,
}

/// Why a price list could not be read.
#[derive(Debug, thiserror::Error)]
pub enum CostError {
    #[error("cannot read {path}: {source}")]
    Read {
        path: String,
        #[source]
        source: std::io::Error,
    },
    #[error("cannot parse {path}: {source}")]
    Parse {
        path: String,
        #[source]
        source: serde_yaml::Error,
    },
}

impl PriceTable {
    pub fn load(path: &Path) -> Result<Self, CostError> {
        let text = std::fs::read_to_string(path).map_err(|source| CostError::Read {
            path: path.display().to_string(),
            source,
        })?;
        let table = serde_yaml::from_str(&text).map_err(|source| CostError::Parse {
            path: path.display().to_string(),
            source,
        })?;
        Ok(table)
    }

    /// The most specific row: an exact runtime and model beats a wildcard.
    pub fn price_for(&self, runtime: &str, model: &str) -> Option<&ModelPrice> {
        let matches = |row: &&ModelPrice| {
            (row.runtime == runtime || row.runtime == "*")
                && (row.model == model || row.model == "*")
        };
        let score = |row: &ModelPrice| {
            let runtime_exact = row.runtime == runtime;
            let model_exact = row.model == model;
            (runtime_exact as u8, model_exact as u8)
        };
        self.prices
            .iter()
            .filter(matches)
            .max_by_key(|row| score(row))
    }

    /// The cost of these token counts, in US dollars.
    pub fn cost(
        &self,
        runtime: &str,
        model: &str,
        input_tokens: u64,
        output_tokens: u64,
    ) -> Option<f64> {
        let price = self.price_for(runtime, model)?;
        Some(
            input_tokens as f64 / 1_000_000.0 * price.input_per_million
                + output_tokens as f64 / 1_000_000.0 * price.output_per_million,
        )
    }

    /// Whether running this model is known to cost money. A model with no price is not blocked.
    pub fn is_paid(&self, runtime: &str, model: &str) -> bool {
        self.price_for(runtime, model)
            .is_some_and(|price| price.input_per_million > 0.0 || price.output_per_million > 0.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn table() -> PriceTable {
        PriceTable {
            prices: vec![
                ModelPrice {
                    runtime: "claude_code".to_string(),
                    model: "sonnet".to_string(),
                    input_per_million: 3.0,
                    output_per_million: 15.0,
                },
                ModelPrice {
                    runtime: "opencode".to_string(),
                    model: "*".to_string(),
                    input_per_million: 1.0,
                    output_per_million: 2.0,
                },
            ],
        }
    }

    #[test]
    fn reads_the_usage_line_our_workers_print() {
        let output = "did the work\nKEPLER_USAGE {\"input_tokens\":1200,\"output_tokens\":300,\"cost_usd\":0.25}\n";
        assert_eq!(
            parse_usage(output),
            Some(Usage {
                input_tokens: Some(1200),
                output_tokens: Some(300),
                cost_usd: Some(0.25),
            })
        );
    }

    #[test]
    fn reads_the_json_result_a_cli_prints_last() {
        let output = "{\"type\":\"result\",\"total_cost_usd\":0.42,\"usage\":{\"input_tokens\":900,\"output_tokens\":100}}";
        assert_eq!(
            parse_usage(output),
            Some(Usage {
                input_tokens: Some(900),
                output_tokens: Some(100),
                cost_usd: Some(0.42),
            })
        );
    }

    #[test]
    fn a_worker_that_reports_nothing_has_no_cost_and_is_not_zero() {
        assert_eq!(parse_usage("all done, works fine"), None);
        assert_eq!(parse_usage("{\"ok\":true}"), None);
    }

    #[test]
    fn the_most_specific_price_wins_and_a_wildcard_still_matches() {
        let table = table();
        assert_eq!(
            table
                .price_for("claude_code", "sonnet")
                .unwrap()
                .input_per_million,
            3.0
        );
        assert!(table.price_for("claude_code", "opus").is_none());
        assert_eq!(
            table.price_for("opencode", "free-model").unwrap().model,
            "*"
        );
    }

    #[test]
    fn money_comes_from_the_reported_cost_first_then_from_the_table() {
        let table = table();
        let reported = Usage {
            input_tokens: Some(1_000_000),
            output_tokens: Some(0),
            cost_usd: Some(0.01),
        };
        assert_eq!(
            reported.cost_with(&table, "claude_code", "sonnet"),
            Some(0.01),
            "the runtime's own number wins"
        );

        let silent_cost = Usage {
            input_tokens: Some(1_000_000),
            output_tokens: Some(1_000_000),
            cost_usd: None,
        };
        assert_eq!(
            silent_cost.cost_with(&table, "claude_code", "sonnet"),
            Some(18.0)
        );
        assert_eq!(
            silent_cost.cost_with(&table, "unknown", "model"),
            None,
            "no price means unknown, not free"
        );
    }

    #[test]
    fn an_unknown_price_is_not_a_zero_and_does_not_block_the_cost_floor() {
        let table = table();
        assert_eq!(
            table.price_for("claude_code", "opus"),
            None,
            "no row: nothing is known"
        );
        assert!(
            !table.is_paid("claude_code", "opus"),
            "the floor is blind on an unknown price, and blindness is not a stop"
        );
    }

    #[test]
    fn the_shipped_price_file_is_valid_and_starts_empty() {
        let path = Path::new(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../config/prices.yaml"
        ));
        let table = PriceTable::load(path).expect("the shipped price file parses");
        assert!(
            table.prices.is_empty(),
            "no price is invented: the owner fills the table"
        );
        assert!(!table.is_paid("claude_code", "sonnet"));
    }
}
