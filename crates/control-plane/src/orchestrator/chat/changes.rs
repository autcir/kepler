//! The changes to the projects themselves that Kepler makes from a chat: a project, its team, its notes,
//! goals and cards.
//!
//! They ran in the window that showed the answer, so a request by voice, or a lead at work with no page
//! open, changed nothing. Here they go through the same handlers as the buttons, with the permissions of
//! the person who asked, and under the permission level of the conversation.
//!
//! The changes of one answer are one action: they build on each other (a project, then its notes), and
//! where Kepler asks first, one yes covers the list the owner has read.

use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    response::IntoResponse,
    Json,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use uuid::Uuid;

use super::actions::{check, project_by_name};
use crate::agents::models::{AgentRegistration, ORCHESTRATOR_SLUG, VERTICAL_AGENTS};
use crate::state::AppState;
use crate::work_branch;

/// What a new member of a team may spend, as the first team of a project gets it.
const DEFAULT_BUDGET_CENTS: i64 = 5000;
/// The mark that tells a copy of an agent made for one project. The page reads it too (`loadout.ts`).
const COPY_MARK: &str = "\n<!-- kepler:loadout ";

/// One change. Any other `ACTION:` line is left for the window.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "do", rename_all = "snake_case")]
pub enum Change {
    CreateProject {
        name: String,
        #[serde(default)]
        folder: Option<String>,
        #[serde(default)]
        purpose: Option<String>,
        #[serde(default)]
        agents: Vec<String>,
        #[serde(default)]
        reviewer: Option<String>,
    },
    SetTeam {
        project: String,
        agents: Vec<String>,
        #[serde(default)]
        reviewer: Option<String>,
    },
    EditProject {
        project: String,
        #[serde(default)]
        name: Option<String>,
        #[serde(default)]
        branch: Option<String>,
        #[serde(default)]
        archived: Option<bool>,
    },
    AddNote {
        project: String,
        #[serde(default, rename = "for")]
        whose: Option<String>,
        title: String,
        text: String,
    },
    EditNote {
        project: String,
        title: String,
        #[serde(default)]
        text: Option<String>,
        #[serde(default)]
        add: Option<String>,
    },
    AddGoal {
        project: String,
        title: String,
        #[serde(default)]
        text: Option<String>,
    },
    AddTask {
        project: String,
        title: String,
        #[serde(default)]
        text: Option<String>,
        #[serde(default)]
        agent: Option<String>,
        #[serde(default)]
        goal: Option<String>,
        #[serde(default)]
        priority: Option<String>,
    },
    MoveTask {
        project: String,
        title: String,
        status: String,
    },
}

type Done = Result<String, String>;

impl Change {
    /// One short line. The long text of a note or a card is in `detail`.
    pub fn describe(&self) -> String {
        let team = |agents: &[String], reviewer: &Option<String>| match said(reviewer) {
            Some(reviewer) => format!("{}, reviewed by {reviewer}", agents.join(", ")),
            None => agents.join(", "),
        };
        match self {
            Self::CreateProject {
                name,
                folder,
                agents,
                reviewer,
                ..
            } => {
                let from = said(folder).map(|folder| format!(" from {folder}"));
                let with = if agents.is_empty() {
                    "the team Kepler chooses".to_string()
                } else {
                    team(agents, reviewer)
                };
                format!(
                    "Create the project {name}{} with {with}",
                    from.unwrap_or_default()
                )
            }
            Self::SetTeam {
                project,
                agents,
                reviewer,
            } => format!("Set the team of {project}: {}", team(agents, reviewer)),
            Self::EditProject {
                project,
                name,
                branch,
                archived,
            } => {
                let mut changes = Vec::new();
                if let Some(name) = said(name) {
                    changes.push(format!("call it {name}"));
                }
                if let Some(branch) = said(branch) {
                    changes.push(format!("work on the branch {branch}"));
                }
                match archived {
                    Some(true) => changes.push("move it to the archive".into()),
                    Some(false) => changes.push("take it out of the archive".into()),
                    None => {}
                }
                format!("Project {project}: {}", changes.join(", "))
            }
            Self::AddNote {
                project,
                whose,
                title,
                ..
            } => format!(
                "Note for {} in {project}: “{title}”",
                said(whose).unwrap_or("project")
            ),
            Self::EditNote {
                project,
                title,
                text,
                ..
            } => {
                let what = if said(text).is_some() {
                    "Rewrite"
                } else {
                    "Add to"
                };
                format!("{what} the note “{title}” of {project}")
            }
            Self::AddGoal { project, title, .. } => format!("Goal in {project}: “{title}”"),
            Self::AddTask {
                project,
                title,
                agent,
                ..
            } => {
                let whose = said(agent).map(|agent| format!(" for {agent}"));
                format!("Card in {project}: “{title}”{}", whose.unwrap_or_default())
            }
            Self::MoveTask {
                project,
                title,
                status,
            } => format!(
                "Move the card “{title}” of {project} to {}",
                status.replace('_', " ")
            ),
        }
    }

    fn long_text(&self) -> Option<&str> {
        match self {
            Self::AddNote { text, .. } => said_str(text),
            Self::EditNote { text, add, .. } => said(text).or(said(add)),
            Self::AddGoal { text, .. } | Self::AddTask { text, .. } => said(text),
            _ => None,
        }
    }
}

/// Every change with its long text: what the owner reads before saying yes.
pub fn detail(changes: &[Change]) -> String {
    let alone = changes.len() == 1;
    changes
        .iter()
        .filter_map(|change| match (change.long_text(), alone) {
            (Some(text), true) => Some(text.to_string()),
            (None, true) => None,
            (Some(text), false) => Some(format!("{}: {text}", change.describe())),
            (None, false) => Some(change.describe()),
        })
        .collect::<Vec<_>>()
        .join("\n\n")
}

pub fn title(changes: &[Change]) -> String {
    match changes {
        [one] => one.describe(),
        many => format!("Make {} changes", many.len()),
    }
}

/// Makes the changes in order. One that fails does not stop the ones after it, and the outcome names it.
pub async fn run(
    state: &AppState,
    headers: &HeaderMap,
    organization_id: Uuid,
    changes: &[Change],
) -> Done {
    let desk = Desk {
        state,
        headers,
        organization_id,
    };
    let mut lines = Vec::new();
    let mut failed = false;
    for change in changes {
        match desk.make(change).await {
            Ok(line) => lines.push(line),
            Err(error) => {
                failed = true;
                lines.push(format!("Not done: {}. {error}", change.describe()));
            }
        }
    }
    let said = lines.join("\n");
    if failed {
        Err(said)
    } else {
        Ok(said)
    }
}

/// A text the model wrote, without the empty ones.
fn said(text: &Option<String>) -> Option<&str> {
    text.as_deref().and_then(said_str)
}

fn said_str(text: &str) -> Option<&str> {
    Some(text.trim()).filter(|text| !text.is_empty())
}

fn same(one: &str, other: &str) -> bool {
    one.trim().to_lowercase() == other.trim().to_lowercase()
}

/// The payload of a handler, written as the page writes it.
fn payload<T: serde::de::DeserializeOwned>(value: Value) -> Result<Json<T>, String> {
    serde_json::from_value(value)
        .map(Json)
        .map_err(|error| error.to_string())
}

struct Desk<'a> {
    state: &'a AppState,
    headers: &'a HeaderMap,
    organization_id: Uuid,
}

impl Desk<'_> {
    fn state(&self) -> State<AppState> {
        State(self.state.clone())
    }

    fn headers(&self) -> HeaderMap {
        self.headers.clone()
    }

    /// The project of that name, when the person who asked can open it.
    async fn project(&self, name: &str) -> Result<Uuid, String> {
        let id = project_by_name(self.state, self.organization_id, name).await?;
        crate::api::guards::ensure_project_access(self.state, self.headers, id)
            .await
            .map_err(|_| format!("There is no project called {name}."))?;
        Ok(id)
    }

    async fn make(&self, change: &Change) -> Done {
        match change {
            Change::CreateProject {
                name,
                folder,
                purpose,
                agents,
                reviewer,
            } => {
                self.create_project(
                    name.trim(),
                    said(folder),
                    said(purpose).unwrap_or_default(),
                    agents,
                    said(reviewer),
                )
                .await
            }
            Change::SetTeam {
                project,
                agents,
                reviewer,
            } => {
                let id = self.project(project).await?;
                self.name_team(id, agents, said(reviewer)).await?;
                Ok(format!("The team of {project} is set."))
            }
            Change::EditProject {
                project,
                name,
                branch,
                archived,
            } => {
                let id = self.project(project).await?;
                let mut body = json!({});
                if let Some(name) = said(name) {
                    if !same(name, project)
                        && project_by_name(self.state, self.organization_id, name)
                            .await
                            .is_ok()
                    {
                        return Err(format!("The project {name} already exists."));
                    }
                    body["name"] = json!(name);
                }
                if let Some(branch) = said(branch) {
                    body["workBranch"] = json!(branch);
                }
                if let Some(archived) = archived {
                    body["status"] = json!(if *archived { "archived" } else { "active" });
                }
                if body == json!({}) {
                    return Err("It does not say what to change.".into());
                }
                let answer = crate::api::projects::update_project(
                    self.state(),
                    self.headers(),
                    Path(id),
                    payload(body)?,
                );
                check(answer.await).await?;
                if let Some(branch) = said(branch) {
                    let folder =
                        super::attached_folder(&self.state.db, self.organization_id, id).await;
                    if let Some(folder) = folder {
                        work_branch::make_here(&folder, branch).await?;
                        work_branch::switch_here(&folder, branch).await?;
                    }
                }
                Ok(format!("{} is changed.", change.describe()))
            }
            Change::AddNote {
                project,
                whose,
                title,
                text,
            } => {
                self.add_note(project, said(whose).unwrap_or("project"), title, text)
                    .await
            }
            Change::EditNote {
                project,
                title,
                text,
                add,
            } => self.edit_note(project, title, said(text), said(add)).await,
            Change::AddGoal {
                project,
                title,
                text,
            } => {
                let id = self.project(project).await?;
                if self.goal(id, title).await?.is_some() {
                    return Ok(format!("The goal “{title}” was already in {project}."));
                }
                let body = json!({ "projectId": id, "title": title, "description": said(text) });
                let answer =
                    crate::project_goals::create_goal(self.state(), self.headers(), Json(body));
                check(answer.await).await?;
                Ok(format!("The goal “{title}” is in {project}."))
            }
            Change::AddTask {
                project,
                title,
                text,
                agent,
                goal,
                priority,
            } => {
                let id = self.project(project).await?;
                let agent = match said(agent) {
                    Some(name) => Some(self.member(id, project, name).await?),
                    None => None,
                };
                let goal =
                    match said(goal) {
                        Some(name) => Some(self.goal(id, name).await?.ok_or_else(|| {
                            format!("There is no goal called {name} in {project}.")
                        })?),
                        None => None,
                    };
                if !self.cards(id, title).await?.is_empty() {
                    return Ok(format!("The card “{title}” was already in {project}."));
                }
                let body = json!({
                    "projectId": id, "title": title, "description": said(text), "status": "todo",
                    "priority": said(priority), "assigneeAgentId": agent, "goalId": goal,
                });
                let answer =
                    crate::project_cards::create_card(self.state(), self.headers(), Json(body));
                check(answer.await).await?;
                Ok(format!("The card “{title}” is in {project}."))
            }
            Change::MoveTask {
                project,
                title,
                status,
            } => {
                let id = self.project(project).await?;
                // Two cards with the same title: touching one by guess could change the wrong one.
                let card = match self.cards(id, title).await?.as_slice() {
                    [card] => *card,
                    [] => return Err(format!("There is no card called {title} in {project}.")),
                    many => {
                        return Err(format!(
                            "{} cards in {project} are called {title}. Use the board.",
                            many.len()
                        ))
                    }
                };
                let answer = crate::swarm::api::update_task(
                    self.state(),
                    self.headers(),
                    Path(card),
                    Json(json!({ "status": status })),
                );
                check(answer.await.into_response()).await?;
                Ok(format!(
                    "The card “{title}” is in {}.",
                    status.replace('_', " ")
                ))
            }
        }
    }

    async fn create_project(
        &self,
        name: &str,
        folder: Option<&str>,
        purpose: &str,
        agents: &[String],
        reviewer: Option<&str>,
    ) -> Done {
        let taken: bool = sqlx::query_scalar(
            "SELECT EXISTS (SELECT 1 FROM projects WHERE organization_id = $1 AND lower(name) = lower($2))",
        )
        .bind(self.organization_id)
        .bind(name)
        .fetch_one(&self.state.db)
        .await
        .map_err(|error| error.to_string())?;
        if taken {
            return Err(format!("The project {name} already exists."));
        }
        // A folder nobody can work in is said now: later there would be a project with half of it missing.
        if let Some(path) = folder.filter(|folder| folder.starts_with('/')) {
            crate::teams::propose::readable(path).map_err(|error| error.message.to_string())?;
        }
        let made = crate::api::projects::create_project(
            self.state(),
            self.headers(),
            payload(json!({ "name": name, "environment": "development" }))?,
        );
        let made = check(made.await.into_response()).await?;
        let id: Uuid = made["project"]["id"]
            .as_str()
            .and_then(|id| id.parse().ok())
            .ok_or("The project was not made.")?;

        // The project stands from here on: what does not follow is said, with the project in place.
        let mut missing = Vec::new();
        let mut branch = "";
        let team = if agents.is_empty() {
            self.choose_team(id, name, purpose, folder).await
        } else {
            self.name_team(id, agents, reviewer).await
        };
        if let Err(error) = team {
            missing.push(format!("Its team is not set: {error}"));
        }
        if let Some(folder) = folder {
            if let Err(error) = self.give_folder(id, folder).await {
                missing.push(format!("Its folder is not attached: {error}"));
            } else if folder.starts_with('/') {
                match work_branch::make_here(std::path::Path::new(folder), work_branch::DEFAULT)
                    .await
                {
                    Ok(true) => {
                        branch =
                            " It had no working branch: I made dev here, and main stays as it is."
                    }
                    Ok(false) => {}
                    Err(error) => missing.push(format!("Its working branch is not made: {error}")),
                }
            }
        }
        if missing.is_empty() {
            Ok(format!("The project {name} is ready.{branch}"))
        } else {
            Err(format!("{name} exists. {}", missing.join(" ")))
        }
    }

    async fn give_folder(&self, id: Uuid, folder: &str) -> Result<(), String> {
        let answer = if folder.starts_with("https://") || folder.starts_with("git@") {
            crate::workspace::clone_github(
                self.state(),
                self.headers(),
                payload(json!({ "url": folder, "projectId": id }))?,
            )
            .await
        } else {
            crate::repositories::attach_local(
                self.state(),
                self.headers(),
                payload(json!({ "localPath": folder, "projectId": id }))?,
            )
            .await
        };
        check(answer).await.map(|_| ())
    }

    /// The team the owner named.
    async fn name_team(
        &self,
        id: Uuid,
        agents: &[String],
        reviewer: Option<&str>,
    ) -> Result<(), String> {
        let all = self.agents().await?;
        let find = |name: &str| {
            all.iter()
                .find(|agent| same(&agent.name, name))
                .ok_or_else(|| format!("There is no agent called {name}."))
        };
        let reviewer = reviewer.map(find).transpose()?;
        let workers = agents
            .iter()
            .map(|name| find(name))
            .collect::<Result<Vec<_>, _>>()?;
        self.save_team(id, &all, &workers, reviewer, "Asked to Kepler")
            .await
    }

    /// Nobody named the agents: Kepler chooses them, with their skills and plugins.
    async fn choose_team(
        &self,
        id: Uuid,
        project: &str,
        purpose: &str,
        folder: Option<&str>,
    ) -> Result<(), String> {
        let here = folder.filter(|folder| folder.starts_with('/'));
        let proposal = crate::teams::propose::propose_team(
            self.state(),
            self.headers(),
            payload(json!({ "name": project, "purpose": purpose, "folder": here.unwrap_or("") }))?,
        );
        let Json(proposal) = proposal.await.map_err(|error| error.message.to_string())?;
        // Read after the proposal, which makes the agents of a new organization.
        let mut all = self.agents().await?;
        let mut dressed = Vec::new();
        for member in proposal.workers.iter().chain(&proposal.reviewer) {
            let Some(base) = all.iter().find(|agent| agent.id == member.agent_id) else {
                return Err("An agent of the team is gone.".into());
            };
            if member.skills.is_empty() && member.plugins.is_empty() {
                dressed.push(base.id);
                continue;
            }
            let copy = self.copy(base, id, project, member).await?;
            dressed.push(copy);
        }
        all = self.agents().await?;
        let of = |id: &Uuid| all.iter().find(|agent| agent.id == *id);
        let split = proposal.workers.len();
        let workers: Vec<_> = dressed[..split].iter().filter_map(of).collect();
        let reviewer = dressed[split..].first().and_then(of);
        self.save_team(id, &all, &workers, reviewer, "Chosen by Kepler")
            .await
    }

    /// An agent with something of its own joins as a copy made for this project: the agent of the other
    /// projects stays as it is.
    async fn copy(
        &self,
        base: &AgentRegistration,
        project_id: Uuid,
        project: &str,
        member: &crate::teams::propose::ProposedMember,
    ) -> Result<Uuid, String> {
        let (name, slug) = copy_names(base, project_id, project);
        let made = crate::agents::api::create_agent(
            self.state(),
            self.headers(),
            payload(json!({
                "name": name, "slug": slug, "runtime": "opencode", "command": "opencode",
                "system_prompt": copy_instructions(base, project_id, &member.skills, &member.plugins),
            }))?,
        );
        let made = check(made.await).await?;
        let copy: Uuid = made["id"]
            .as_str()
            .and_then(|id| id.parse().ok())
            .ok_or("The agent was not made.")?;
        let dressed = crate::agents::api::update_agent(
            self.state(),
            self.headers(),
            Path(copy),
            payload(json!({
                "assigned_skill_slugs": member.skills, "assigned_plugin_ids": member.plugins, "model": "",
            }))?,
        );
        check(dressed.await).await?;
        Ok(copy)
    }

    async fn agents(&self) -> Result<Vec<AgentRegistration>, String> {
        let agents = self.state.agents.list(self.organization_id, None).await;
        let mut agents = agents.map_err(|error| error.to_string())?;
        agents.retain(|agent| agent.enabled);
        Ok(agents)
    }

    /// One lead, the workers, at most one reviewer. Who stays keeps its budget, and a monitor stays one.
    async fn save_team(
        &self,
        id: Uuid,
        all: &[AgentRegistration],
        workers: &[&AgentRegistration],
        reviewer: Option<&AgentRegistration>,
        note: &str,
    ) -> Result<(), String> {
        let lead = all
            .iter()
            .find(|agent| agent.slug.as_deref() == Some(ORCHESTRATOR_SLUG))
            .ok_or("Kepler is not among the agents of this workspace.")?;
        let before = self.team(id).await?;
        let member = |agent: &AgentRegistration, role: &str| {
            let was = before.iter().find(|member| member.agent_id == agent.id);
            let role = match was {
                Some(was) if role == "worker" && was.role == "monitor" => "monitor",
                _ => role,
            };
            let budget = match was {
                Some(was) => was.budget_limit_cents,
                None if role == "coordinator" => None,
                None => Some(DEFAULT_BUDGET_CENTS),
            };
            let vertical = VERTICAL_AGENTS
                .iter()
                .find(|(_, name, _)| *name == agent.name)
                .map_or("", |(slug, _, _)| *slug);
            json!({ "agent_id": agent.id, "role": role, "vertical": vertical, "budget_limit_cents": budget })
        };
        let mut members = vec![member(lead, "coordinator")];
        let reviewer = reviewer.filter(|agent| agent.id != lead.id);
        for worker in workers {
            if worker.id != lead.id && reviewer.is_none_or(|reviewer| reviewer.id != worker.id) {
                members.push(member(worker, "worker"));
            }
        }
        members.extend(reviewer.map(|agent| member(agent, "reviewer")));
        let saved = crate::teams::api::update_team(
            self.state(),
            self.headers(),
            Path(id),
            payload(json!({ "members": members, "note": note }))?,
        );
        saved
            .await
            .map(|_| ())
            .map_err(|error| error.message.to_string())
    }

    async fn team(&self, id: Uuid) -> Result<Vec<crate::teams::models::TeamMember>, String> {
        let view = self.state.teams.view(id).await;
        let view = view.map_err(|error| error.to_string())?;
        Ok(view.map(|view| view.members).unwrap_or_default())
    }

    /// The agent of that name in the team. A copy made for this project answers to the name of its agent.
    async fn member(&self, id: Uuid, project: &str, name: &str) -> Result<Uuid, String> {
        let team = self.team(id).await?;
        let agents = self.agents().await?;
        agents
            .iter()
            .filter(|agent| team.iter().any(|member| member.agent_id == agent.id))
            .find(|agent| {
                same(&agent.name, name)
                    || (agent.system_prompt.contains(COPY_MARK)
                        && agent
                            .name
                            .split_once(" · ")
                            .is_some_and(|(base, _)| same(base, name)))
            })
            .map(|agent| agent.id)
            .ok_or_else(|| format!("{name} is not in the team of {project}."))
    }

    async fn goal(&self, id: Uuid, title: &str) -> Result<Option<Uuid>, String> {
        sqlx::query_scalar(
            "SELECT id FROM project_goals WHERE project_id = $1 AND lower(title) = lower($2) LIMIT 1",
        )
        .bind(id)
        .bind(title.trim())
        .fetch_optional(&self.state.db)
        .await
        .map_err(|error| error.to_string())
    }

    async fn cards(&self, id: Uuid, title: &str) -> Result<Vec<Uuid>, String> {
        sqlx::query_scalar(
            "SELECT id FROM project_task_cards WHERE project_id = $1 AND lower(title) = lower($2)",
        )
        .bind(id)
        .bind(title.trim())
        .fetch_all(&self.state.db)
        .await
        .map_err(|error| error.to_string())
    }

    /// The notes of that title that the person can read from this project.
    async fn notes(&self, id: Uuid, title: &str) -> Result<Vec<Value>, String> {
        let listed = crate::brain::notes::list_notes(
            self.state(),
            self.headers(),
            Path(id.to_string()),
            Query(serde_json::from_value(json!({})).map_err(|error| error.to_string())?),
        );
        let mut listed = check(listed.await).await?;
        let notes = listed["notes"].as_array_mut().map(std::mem::take);
        let mut notes = notes.unwrap_or_default();
        notes.retain(|note| note["title"].as_str().is_some_and(|held| same(held, title)));
        Ok(notes)
    }

    async fn add_note(&self, project: &str, whose: &str, title: &str, text: &str) -> Done {
        let id = self.project(project).await?;
        let (scope, agent) = match whose.to_lowercase().as_str() {
            scope @ ("project" | "team") => (scope.to_string(), None),
            _ => (
                "agent".to_string(),
                Some(self.member(id, project, whose).await?),
            ),
        };
        let held = self.notes(id, title).await?.iter().any(|note| {
            note["scope"] == json!(scope)
                && agent.is_none_or(|agent| note["scopeId"] == json!(agent))
        });
        if held {
            return Ok(format!("The note “{title}” was already in {project}."));
        }
        let body = json!({ "scope": scope, "agentId": agent, "kind": "context", "title": title, "content": text });
        let made = crate::brain::notes::create_note(
            self.state(),
            self.headers(),
            Path(id.to_string()),
            Json(body),
        );
        check(made.await).await?;
        Ok(format!("The note “{title}” is in the Brain of {project}."))
    }

    async fn edit_note(
        &self,
        project: &str,
        title: &str,
        text: Option<&str>,
        add: Option<&str>,
    ) -> Done {
        let id = self.project(project).await?;
        let notes = self.notes(id, title).await?;
        let note = match notes.as_slice() {
            [note] => note,
            [] => return Err(format!("There is no note called {title} in {project}.")),
            many => {
                return Err(format!(
                    "{} notes in {project} are called {title}. Use the Brain.",
                    many.len()
                ))
            }
        };
        let held = note["content"].as_str().unwrap_or_default();
        let content = match (text, add) {
            (Some(text), _) => text.to_string(),
            (None, Some(add)) if held.contains(add) => {
                return Ok(format!("The note “{title}” already says it."))
            }
            (None, Some(add)) => format!("{}\n\n{add}", held.trim_end()),
            (None, None) => return Err("It does not say what to write.".into()),
        };
        let saved = crate::brain::notes::patch_note(
            self.state(),
            self.headers(),
            Path((
                id.to_string(),
                note["id"].as_str().unwrap_or_default().to_string(),
            )),
            Json(json!({ "content": content })),
        );
        check(saved.await).await?;
        Ok(format!("The note “{title}” of {project} is changed."))
    }
}

fn clean(text: &str) -> String {
    let mut out = String::new();
    for letter in text.to_lowercase().chars() {
        if letter.is_ascii_alphanumeric() {
            out.push(letter);
        } else if !out.is_empty() && !out.ends_with('-') {
            out.push('-');
        }
    }
    out.trim_end_matches('-').to_string()
}

/// The name and the slug the page gives to the same copy (`loadout.ts`), so that both find it again.
fn copy_names(base: &AgentRegistration, project_id: Uuid, project: &str) -> (String, String) {
    let name = format!("{} · {project}", base.name)
        .chars()
        .take(100)
        .collect();
    let id = base.id.to_string();
    let stem = base.slug.as_deref().filter(|slug| !slug.is_empty());
    let stem = clean(stem.map_or(&id[..8], |slug| {
        slug.strip_prefix("catalog-").unwrap_or(slug)
    }));
    let project_id = project_id.to_string();
    let end = &project_id[project_id.len() - 12..];
    (
        name,
        format!("catalog-{}-p-{end}", &stem[..stem.len().min(80)]),
    )
}

fn copy_instructions(
    base: &AgentRegistration,
    project_id: Uuid,
    skills: &[String],
    plugins: &[String],
) -> String {
    let own = said_str(&base.system_prompt)
        .map(str::to_string)
        .unwrap_or_else(|| format!("You are {}.", base.name));
    // `-->` would end the marker early.
    let marker = json!({
        "base": base.id, "project": project_id, "skills": skills, "plugins": plugins, "notes": "", "model": "",
    })
    .to_string()
    .replace('>', "\\u003e");
    format!("{own}{COPY_MARK}{marker} -->")
}
