use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlannedTask {
    pub id: String,
    pub prompt: String,
    /// Files or directories this task may create or modify. Empty means unrestricted.
    #[serde(default)]
    pub owned_paths: Vec<String>,
    #[serde(default)]
    pub depends_on: Vec<String>,
    /// The agent that runs this task, when it differs from the engine default.
    #[serde(default)]
    pub launch: Option<crate::runner::AgentLaunch>,
    /// A shell command that must exit 0 before the task is accepted. Falls back to
    /// `SwarmConfig::verify_command`.
    #[serde(default)]
    pub verify: Option<String>,
    /// A reviewer: it must not change a single file, and nothing is committed for it.
    #[serde(default)]
    pub read_only: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SwarmPlan {
    pub goal: String,
    pub tasks: Vec<PlannedTask>,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum PlanError {
    #[error("plan has no tasks")]
    Empty,
    #[error("duplicate task id: {0}")]
    DuplicateTask(String),
    #[error("task {task} depends on unknown task {dependency}")]
    UnknownDependency { task: String, dependency: String },
    #[error("dependency cycle among: {0}")]
    Cycle(String),
    #[error("tasks {first} and {second} run in parallel but both own {path}")]
    OwnershipOverlap {
        first: String,
        second: String,
        path: String,
    },
}

impl SwarmPlan {
    /// Groups tasks into waves. Every task in a wave only depends on earlier waves, so a wave
    /// can run fully in parallel. Tasks that run in parallel must not own overlapping paths.
    pub fn waves(&self) -> Result<Vec<Vec<usize>>, PlanError> {
        if self.tasks.is_empty() {
            return Err(PlanError::Empty);
        }

        let mut index: BTreeMap<&str, usize> = BTreeMap::new();
        for (position, task) in self.tasks.iter().enumerate() {
            if index.insert(task.id.as_str(), position).is_some() {
                return Err(PlanError::DuplicateTask(task.id.clone()));
            }
        }

        for task in &self.tasks {
            for dependency in &task.depends_on {
                if !index.contains_key(dependency.as_str()) {
                    return Err(PlanError::UnknownDependency {
                        task: task.id.clone(),
                        dependency: dependency.clone(),
                    });
                }
            }
        }

        let total = self.tasks.len();
        let mut done: BTreeSet<usize> = BTreeSet::new();
        let mut waves = Vec::new();

        while done.len() < total {
            let wave: Vec<usize> = (0..total)
                .filter(|candidate| !done.contains(candidate))
                .filter(|candidate| {
                    self.tasks[*candidate]
                        .depends_on
                        .iter()
                        .all(|dependency| done.contains(&index[dependency.as_str()]))
                })
                .collect();

            if wave.is_empty() {
                let stuck: Vec<&str> = (0..total)
                    .filter(|candidate| !done.contains(candidate))
                    .map(|candidate| self.tasks[candidate].id.as_str())
                    .collect();
                return Err(PlanError::Cycle(stuck.join(", ")));
            }

            check_ownership(&self.tasks, &wave)?;
            done.extend(wave.iter().copied());
            waves.push(wave);
        }

        Ok(waves)
    }
}

fn check_ownership(tasks: &[PlannedTask], wave: &[usize]) -> Result<(), PlanError> {
    for (position, &first) in wave.iter().enumerate() {
        for &second in &wave[position + 1..] {
            for left in &tasks[first].owned_paths {
                for right in &tasks[second].owned_paths {
                    if paths_overlap(left, right) {
                        return Err(PlanError::OwnershipOverlap {
                            first: tasks[first].id.clone(),
                            second: tasks[second].id.clone(),
                            path: left.clone(),
                        });
                    }
                }
            }
        }
    }
    Ok(())
}

/// True when two paths are equal or one is a directory containing the other.
pub fn paths_overlap(a: &str, b: &str) -> bool {
    let a = a.trim_end_matches('/');
    let b = b.trim_end_matches('/');
    a == b || is_within(a, b) || is_within(b, a)
}

/// True when `file` is exactly `owned` or lives inside the directory `owned`.
pub fn path_is_owned(file: &str, owned: &str) -> bool {
    let file = file.trim_end_matches('/');
    let owned = owned.trim_end_matches('/');
    file == owned || is_within(file, owned)
}

fn is_within(path: &str, directory: &str) -> bool {
    path.strip_prefix(directory)
        .is_some_and(|rest| rest.starts_with('/'))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn task(id: &str, deps: &[&str], paths: &[&str]) -> PlannedTask {
        PlannedTask {
            id: id.to_string(),
            prompt: format!("do {id}"),
            owned_paths: paths.iter().map(|p| p.to_string()).collect(),
            depends_on: deps.iter().map(|d| d.to_string()).collect(),
            launch: None,
            verify: None,
            read_only: false,
        }
    }

    fn plan(tasks: Vec<PlannedTask>) -> SwarmPlan {
        SwarmPlan {
            goal: "test".to_string(),
            tasks,
        }
    }

    #[test]
    fn orders_a_diamond_into_waves() {
        let plan = plan(vec![
            task("a", &[], &["a.txt"]),
            task("b", &[], &["b.txt"]),
            task("c", &["a", "b"], &["c.txt"]),
        ]);
        assert_eq!(plan.waves().expect("valid plan"), vec![vec![0, 1], vec![2]]);
    }

    #[test]
    fn rejects_cycles_and_self_dependencies() {
        let cycle = plan(vec![task("a", &["b"], &[]), task("b", &["a"], &[])]);
        assert!(matches!(cycle.waves(), Err(PlanError::Cycle(_))));

        let selfish = plan(vec![task("a", &["a"], &[])]);
        assert!(matches!(selfish.waves(), Err(PlanError::Cycle(_))));
    }

    #[test]
    fn rejects_unknown_dependencies_duplicates_and_empty_plans() {
        let unknown = plan(vec![task("a", &["ghost"], &[])]);
        assert!(matches!(
            unknown.waves(),
            Err(PlanError::UnknownDependency { .. })
        ));

        let duplicate = plan(vec![task("a", &[], &[]), task("a", &[], &[])]);
        assert_eq!(
            duplicate.waves(),
            Err(PlanError::DuplicateTask("a".to_string()))
        );

        assert_eq!(plan(vec![]).waves(), Err(PlanError::Empty));
    }

    #[test]
    fn overlap_only_matters_between_parallel_tasks() {
        let parallel = plan(vec![
            task("a", &[], &["src"]),
            task("b", &[], &["src/lib.rs"]),
        ]);
        assert!(matches!(
            parallel.waves(),
            Err(PlanError::OwnershipOverlap { .. })
        ));

        let sequential = plan(vec![
            task("a", &[], &["src"]),
            task("b", &["a"], &["src/lib.rs"]),
        ]);
        assert_eq!(sequential.waves().expect("valid plan").len(), 2);
    }

    #[test]
    fn path_matching_respects_directory_boundaries() {
        assert!(!paths_overlap("src/a", "src/ab"));
        assert!(paths_overlap("src", "src/a.rs"));
        assert!(paths_overlap("src/", "src/a.rs"));
        assert!(path_is_owned("src/a.rs", "src"));
        assert!(!path_is_owned("srcs/a.rs", "src"));
        assert!(path_is_owned("a.txt", "a.txt"));
    }
}
