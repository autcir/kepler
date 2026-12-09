//! Kepler Research Engine (K15, K16, K18).
//!
//! - K15: Reproducible baseline/candidate experiments with explicit metric direction,
//!   resource budgets, and keep/discard decisions (`karpathy/autoresearch`, MIT).
//! - K16: Deep Research evidence ledger with claim verification and conflict tracking.
//! - K18: Autonomous Experiment Lab gate ensuring tests pass before promotion.

use std::collections::BTreeMap;
use std::path::Path;
use std::process::Stdio;
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use thiserror::Error;
use tokio::process::Command;
use tokio::time::timeout;
use uuid::Uuid;

#[derive(Debug, Error)]
pub enum ResearchError {
    #[error("experiment metric name cannot be empty")]
    EmptyMetric,
    #[error("experiment working directory does not exist: {0}")]
    InvalidWorkingDir(String),
    #[error("command execution failed: {0}")]
    ExecutionFailed(String),
    #[error("experiment timed out after {0}s")]
    TimedOut(u64),
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MetricDirection {
    Minimize,
    Maximize,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ExperimentDecision {
    Keep,
    Discard,
    BaselineRecorded,
    RejectedGateFailed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HardwareBudget {
    pub max_duration_secs: u64,
    pub max_ram_mb: Option<u64>,
    pub max_vram_mb: Option<u64>,
    pub allow_network: bool,
}

impl Default for HardwareBudget {
    fn default() -> Self {
        Self {
            max_duration_secs: 300,
            max_ram_mb: Some(8192),
            max_vram_mb: Some(8192),
            allow_network: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExperimentManifest {
    pub id: Uuid,
    pub title: String,
    pub hypothesis: String,
    pub metric_name: String,
    pub direction: MetricDirection,
    pub budget: HardwareBudget,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExperimentOutcome {
    pub experiment_id: Uuid,
    pub revision_label: String,
    pub metric_name: String,
    pub baseline_value: Option<f64>,
    pub candidate_value: f64,
    pub tests_passed: bool,
    pub duration_ms: u64,
    pub decision: ExperimentDecision,
    pub stdout_excerpt: String,
    pub recorded_at: DateTime<Utc>,
}

pub fn evaluate_candidate(
    manifest: &ExperimentManifest,
    baseline_value: Option<f64>,
    candidate_value: f64,
    tests_passed: bool,
) -> ExperimentDecision {
    if !tests_passed {
        return ExperimentDecision::RejectedGateFailed;
    }
    let Some(base) = baseline_value else {
        return ExperimentDecision::BaselineRecorded;
    };
    let improved = match manifest.direction {
        MetricDirection::Minimize => candidate_value < base,
        MetricDirection::Maximize => candidate_value > base,
    };
    if improved {
        ExperimentDecision::Keep
    } else {
        ExperimentDecision::Discard
    }
}

pub async fn run_timed_benchmark(
    manifest: &ExperimentManifest,
    working_dir: &Path,
    program: &str,
    args: &[String],
    baseline_value: Option<f64>,
) -> Result<ExperimentOutcome, ResearchError> {
    if manifest.metric_name.trim().is_empty() {
        return Err(ResearchError::EmptyMetric);
    }
    if !working_dir.exists() || !working_dir.is_dir() {
        return Err(ResearchError::InvalidWorkingDir(
            working_dir.display().to_string(),
        ));
    }

    let start = Instant::now();
    let mut cmd = Command::new(program);
    cmd.args(args)
        .current_dir(working_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    // Sanitized env: never pass secrets into autonomous experiments.
    cmd.env_clear();
    if let Ok(path) = std::env::var("PATH") {
        cmd.env("PATH", path);
    }
    if let Ok(home) = std::env::var("HOME") {
        cmd.env("HOME", home);
    }

    let dur = Duration::from_secs(manifest.budget.max_duration_secs.max(1));
    let output = match timeout(dur, cmd.output()).await {
        Ok(Ok(out)) => out,
        Ok(Err(err)) => return Err(ResearchError::ExecutionFailed(err.to_string())),
        Err(_) => return Err(ResearchError::TimedOut(manifest.budget.max_duration_secs)),
    };

    let elapsed_ms = u64::try_from(start.elapsed().as_millis()).unwrap_or(u64::MAX);
    let tests_passed = output.status.success();
    let stdout = String::from_utf8_lossy(&output.stdout).into_owned();
    let candidate_value =
        parse_metric_from_output(&stdout, &manifest.metric_name).unwrap_or(elapsed_ms as f64);

    let decision = evaluate_candidate(manifest, baseline_value, candidate_value, tests_passed);

    Ok(ExperimentOutcome {
        experiment_id: manifest.id,
        revision_label: "candidate".into(),
        metric_name: manifest.metric_name.clone(),
        baseline_value,
        candidate_value,
        tests_passed,
        duration_ms: elapsed_ms,
        decision,
        stdout_excerpt: stdout.chars().take(1024).collect(),
        recorded_at: Utc::now(),
    })
}

fn parse_metric_from_output(stdout: &str, metric_name: &str) -> Option<f64> {
    let prefix = format!("{metric_name}=");
    for line in stdout.lines() {
        if let Some(rest) = line.trim().strip_prefix(&prefix) {
            if let Ok(val) = rest.trim().parse::<f64>() {
                return Some(val);
            }
        }
    }
    None
}

// --- K16: Deep Research Evidence Ledger ---

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum VerificationStatus {
    Unverified,
    Verified,
    Conflicting,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResearchSource {
    pub id: Uuid,
    pub url_or_ref: String,
    pub published_at: Option<String>,
    pub acquired_at: DateTime<Utc>,
    pub excerpt: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResearchClaim {
    pub id: Uuid,
    pub statement: String,
    pub source_ids: Vec<Uuid>,
    pub status: VerificationStatus,
    pub conflict_notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeepResearchReport {
    pub id: Uuid,
    pub topic: String,
    pub questions: Vec<String>,
    pub sources: Vec<ResearchSource>,
    pub claims: Vec<ResearchClaim>,
    pub provider_status: BTreeMap<String, String>,
    pub created_at: DateTime<Utc>,
}

pub fn verify_claim_against_sources(
    claim: &mut ResearchClaim,
    sources: &[ResearchSource],
    has_conflict: bool,
) {
    let valid_ids: std::collections::HashSet<Uuid> = sources.iter().map(|s| s.id).collect();
    let has_valid_source =
        !claim.source_ids.is_empty() && claim.source_ids.iter().all(|id| valid_ids.contains(id));

    if !has_valid_source {
        claim.status = VerificationStatus::Unverified;
        return;
    }
    claim.status = if has_conflict {
        VerificationStatus::Conflicting
    } else {
        VerificationStatus::Verified
    };
}

pub fn run_isolated_worktree_experiment(
    repo_root: &Path,
    manifest: &ExperimentManifest,
    program: &str,
    args: &[String],
    baseline_value: Option<f64>,
) -> Result<ExperimentOutcome, ResearchError> {
    if !repo_root.exists() || !repo_root.is_dir() {
        return Err(ResearchError::InvalidWorkingDir(
            repo_root.display().to_string(),
        ));
    }

    let wt_dir = std::env::temp_dir().join(format!("kepler-exp-wt-{}", manifest.id));
    let _ = std::fs::remove_dir_all(&wt_dir);

    let add_out = std::process::Command::new("git")
        .arg("-C")
        .arg(repo_root)
        .args(["worktree", "add", "--detach"])
        .arg(&wt_dir)
        .arg("HEAD")
        .output()
        .map_err(|e| ResearchError::ExecutionFailed(e.to_string()))?;

    if !add_out.status.success() {
        return Err(ResearchError::ExecutionFailed(
            String::from_utf8_lossy(&add_out.stderr).into_owned(),
        ));
    }

    let start = Instant::now();
    let mut cmd = std::process::Command::new(program);
    cmd.args(args)
        .current_dir(&wt_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .env_clear();
    if let Ok(path) = std::env::var("PATH") {
        cmd.env("PATH", path);
    }

    let exec_res = cmd.output();

    // Always clean up isolated worktree (rollback) without touching main.
    let _ = std::process::Command::new("git")
        .arg("-C")
        .arg(repo_root)
        .args(["worktree", "remove", "--force"])
        .arg(&wt_dir)
        .output();
    let _ = std::fs::remove_dir_all(&wt_dir);

    let out = exec_res.map_err(|e| ResearchError::ExecutionFailed(e.to_string()))?;
    let elapsed_ms = u64::try_from(start.elapsed().as_millis()).unwrap_or(u64::MAX);
    let tests_passed = out.status.success();
    let stdout = String::from_utf8_lossy(&out.stdout).into_owned();
    let candidate_value =
        parse_metric_from_output(&stdout, &manifest.metric_name).unwrap_or(elapsed_ms as f64);
    let decision = evaluate_candidate(manifest, baseline_value, candidate_value, tests_passed);

    Ok(ExperimentOutcome {
        experiment_id: manifest.id,
        revision_label: "worktree-candidate".into(),
        metric_name: manifest.metric_name.clone(),
        baseline_value,
        candidate_value,
        tests_passed,
        duration_ms: elapsed_ms,
        decision,
        stdout_excerpt: stdout.chars().take(1024).collect(),
        recorded_at: Utc::now(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keep_discard_and_gate_rejection_are_deterministic() {
        let manifest = ExperimentManifest {
            id: Uuid::new_v4(),
            title: "Optimize latency".into(),
            hypothesis: "Reduce allocations".into(),
            metric_name: "latency_ms".into(),
            direction: MetricDirection::Minimize,
            budget: HardwareBudget::default(),
        };

        assert_eq!(
            evaluate_candidate(&manifest, None, 120.0, true),
            ExperimentDecision::BaselineRecorded
        );
        assert_eq!(
            evaluate_candidate(&manifest, Some(120.0), 95.0, true),
            ExperimentDecision::Keep
        );
        assert_eq!(
            evaluate_candidate(&manifest, Some(120.0), 140.0, true),
            ExperimentDecision::Discard
        );
        // Even if faster, broken tests are never promoted.
        assert_eq!(
            evaluate_candidate(&manifest, Some(120.0), 10.0, false),
            ExperimentDecision::RejectedGateFailed
        );
    }

    #[tokio::test]
    async fn executes_isolated_benchmark_and_parses_metric() {
        let manifest = ExperimentManifest {
            id: Uuid::new_v4(),
            title: "Parse metric".into(),
            hypothesis: "Benchmark echo".into(),
            metric_name: "latency_ms".into(),
            direction: MetricDirection::Minimize,
            budget: HardwareBudget::default(),
        };

        let out = run_timed_benchmark(
            &manifest,
            Path::new("/tmp"),
            "sh",
            &["-c".into(), "echo latency_ms=42.5".into()],
            Some(50.0),
        )
        .await
        .expect("run benchmark");

        assert!(out.tests_passed);
        assert_eq!(out.candidate_value, 42.5);
        assert_eq!(out.decision, ExperimentDecision::Keep);
    }

    #[test]
    fn verifies_deep_research_claims_against_real_sources() {
        let s1 = ResearchSource {
            id: Uuid::new_v4(),
            url_or_ref: "https://example.org/spec".into(),
            published_at: Some("2026-12-01".into()),
            acquired_at: Utc::now(),
            excerpt: "Latency improved by 20%".into(),
        };
        let mut verified_claim = ResearchClaim {
            id: Uuid::new_v4(),
            statement: "Latency improved".into(),
            source_ids: vec![s1.id],
            status: VerificationStatus::Unverified,
            conflict_notes: None,
        };
        verify_claim_against_sources(&mut verified_claim, std::slice::from_ref(&s1), false);
        assert_eq!(verified_claim.status, VerificationStatus::Verified);

        let mut unverified_claim = ResearchClaim {
            id: Uuid::new_v4(),
            statement: "Unsupported claim".into(),
            source_ids: vec![Uuid::new_v4()],
            status: VerificationStatus::Unverified,
            conflict_notes: None,
        };
        verify_claim_against_sources(&mut unverified_claim, std::slice::from_ref(&s1), false);
        assert_eq!(unverified_claim.status, VerificationStatus::Unverified);
    }

    #[test]
    fn runs_experiment_in_isolated_git_worktree_and_rolls_back() {
        let repo = std::env::temp_dir().join(format!("kepler-k18-repo-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&repo);
        std::fs::create_dir_all(&repo).unwrap();
        std::process::Command::new("git")
            .arg("-C")
            .arg(&repo)
            .arg("init")
            .output()
            .unwrap();
        std::fs::write(repo.join("README.md"), "baseline\n").unwrap();
        std::process::Command::new("git")
            .arg("-C")
            .arg(&repo)
            .args(["add", "."])
            .output()
            .unwrap();
        std::process::Command::new("git")
            .arg("-C")
            .arg(&repo)
            .args([
                "-c",
                "user.name=Kepler",
                "-c",
                "user.email=kepler@local",
                "commit",
                "-m",
                "init",
            ])
            .output()
            .unwrap();

        let manifest = ExperimentManifest {
            id: Uuid::new_v4(),
            title: "Worktree isolation".into(),
            hypothesis: "Clean rollback".into(),
            metric_name: "score".into(),
            direction: MetricDirection::Maximize,
            budget: HardwareBudget::default(),
        };

        let outcome = run_isolated_worktree_experiment(
            &repo,
            &manifest,
            "sh",
            &[
                "-c".into(),
                "touch candidate_only.txt && echo score=99.0".into(),
            ],
            Some(80.0),
        )
        .expect("worktree experiment");

        assert_eq!(outcome.decision, ExperimentDecision::Keep);
        assert!(!repo.join("candidate_only.txt").exists());
        let _ = std::fs::remove_dir_all(&repo);
    }
}
