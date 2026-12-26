//! How much Kepler does alone in a conversation. The level is kept and applied here, on the server: the page
//! shows it, and what the model is told about it is only a courtesy.

use axum::{
    extract::{Query, State},
    http::HeaderMap,
    Json,
};
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use utoipa::{IntoParams, ToSchema};

use super::actions::ServerAction;
use crate::api::{auth::require_auth, guards};
use crate::auth::{AuthContext, Role};
use crate::error::ApiError;
use crate::state::AppState;

/// How long `free` lasts, by the clock of the server.
const FREE_HOURS: i64 = 8;

/// From the most careful to the least, so the smaller of two levels is the safer one.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum Level {
    /// Reads and reports, changes nothing.
    Watch,
    /// Stops before every change.
    Ask,
    /// Works, and asks for the serious things.
    Act,
    /// Stops only at the fixed limits.
    Free,
}

const LEVELS: [Level; 4] = [Level::Watch, Level::Ask, Level::Act, Level::Free];

/// What happens to an action of an answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Verdict {
    Run,
    /// Waits for the yes of a person.
    Wait,
    Refuse,
}

impl Level {
    fn code(self) -> &'static str {
        match self {
            Self::Watch => "watch",
            Self::Ask => "ask",
            Self::Act => "act",
            Self::Free => "free",
        }
    }

    fn named(code: &str) -> Option<Self> {
        LEVELS.into_iter().find(|level| level.code() == code)
    }

    /// A level nobody can read counts as `Ask`.
    fn read(code: &str) -> Self {
        Self::named(code).unwrap_or(Self::Ask)
    }

    /// Whether the model may work with its own tools in its copy of the project, and start the orders it wrote.
    pub fn works_alone(self) -> bool {
        self >= Self::Act
    }

    pub fn verdict(self, action: &ServerAction) -> Verdict {
        use ServerAction as A;
        match (action, self) {
            // It changes nothing.
            (A::SessionRead { .. }, _) => Verdict::Run,
            // Only a person answers these, at every level: money, releases, customers and deletions are in them.
            (A::AskOwner { .. }, _) => Verdict::Wait,
            (_, Self::Watch) => Verdict::Refuse,
            (A::DiscardBranch { .. } | A::Approve { .. } | A::Reject { .. }, _) => Verdict::Wait,
            (A::MergeBranch { .. }, Self::Free) => Verdict::Run,
            (A::MergeBranch { .. }, _) => Verdict::Wait,
            // To stop is always safe. A lead that gets a message has a level of its own.
            (A::StopWorkers { .. } | A::TellLead { .. }, _) => Verdict::Run,
            // A CLI in a terminal is not closed in, and asks there before it touches the files of the owner:
            // what is written to it can be the yes, and only a person says that.
            (A::SessionSend { .. } | A::SessionKey { .. }, _) => Verdict::Wait,
            (A::SessionStart { .. } | A::SessionStop { .. } | A::AppChanges { .. }, Self::Ask) => {
                Verdict::Wait
            }
            (A::SessionStart { .. } | A::SessionStop { .. } | A::AppChanges { .. }, _) => {
                Verdict::Run
            }
        }
    }

    /// What the model is told, so that it does not promise what the server refuses.
    pub fn told(self) -> &'static str {
        match self {
            Self::Watch => "# Permission: watch\nThe owner chose that you only read and report here. Change nothing, write no orders and no ACTION line that changes something: the server refuses them. Say what you would do.",
            Self::Ask => "# Permission: ask\nThe owner chose that you stop before every change here. You can read. For a change write the orders or the ACTION line: the server keeps them until the owner says yes. Never say that something is done before that.",
            Self::Act => "# Permission: work alone\nThe owner chose that you work alone here. Merges, deletions, releases, money and customers still wait for a yes.",
            Self::Free => "# Permission: no brakes\nThe owner chose, for a few hours, that you go on without asking here. Releases, money, passwords, deletions, customers and files outside the project still wait for a yes: ask for it and go on with the rest.",
        }
    }
}

/// What is kept for a conversation, or as the starting level of a person.
#[derive(Debug, Clone, sqlx::FromRow)]
struct Kept {
    level: String,
    level_before: Option<String>,
    free_until: Option<DateTime<Utc>>,
    set_at: DateTime<Utc>,
}

impl Kept {
    fn at(&self, now: DateTime<Utc>) -> Level {
        match Level::read(&self.level) {
            Level::Free if self.free_until.is_none_or(|until| now >= until) => self.before(),
            level => level,
        }
    }

    fn before(&self) -> Level {
        // Never `free` again, whatever is written there.
        Level::read(self.level_before.as_deref().unwrap_or_default()).min(Level::Act)
    }
}

/// The highest level this person may choose, on a machine that can close a chat in (`fenced`) or not.
fn ceiling(role: Role, fenced: bool) -> Level {
    let most = match role {
        Role::Owner => Level::Free,
        Role::Admin | Role::Member => Level::Act,
        Role::Viewer => Level::Watch,
    };
    most.min(if fenced { Level::Free } else { Level::Ask })
}

/// Without the fence the limits on keys, money and other files would be only words, so a chat that would work
/// alone asks. Whoever runs the server can say otherwise, with `KEPLER_WORKER_FENCE=off`.
fn fenced() -> bool {
    super::closed::fence() != kepler_swarm_engine::fence::ChatFence::Missing
}

/// The level that holds now: the one of the conversation, else the one the person starts from, and never above
/// `most`, what the role and the machine allow. What starts by itself never has `free`.
fn holds(
    conversation: Option<&Kept>,
    starting: Level,
    most: Level,
    by_itself: bool,
    now: DateTime<Utc>,
) -> Level {
    let chosen = conversation.map_or(starting, |kept| kept.at(now));
    let alone = if by_itself { Level::Act } else { Level::Free };
    chosen.min(most).min(alone)
}

async fn kept(
    pool: &PgPool,
    context: &AuthContext,
    conversation: &str,
) -> Result<Option<Kept>, sqlx::Error> {
    sqlx::query_as(
        "SELECT level, level_before, free_until, set_at FROM permission_levels \
         WHERE organization_id = $1 AND user_id = $2 AND conversation_id = $3",
    )
    .bind(context.organization.id)
    .bind(context.user.id)
    .bind(conversation)
    .fetch_optional(pool)
    .await
}

/// Who set this server up starts from `act`, everybody else from `ask`.
async fn starting(pool: &PgPool, context: &AuthContext) -> Result<Level, sqlx::Error> {
    if let Some(kept) = kept(pool, context, "").await? {
        return Ok(kept.at(Utc::now()).min(Level::Act));
    }
    let set_up = crate::library::set_up_by(pool, context.organization.id, context.user.id).await?;
    Ok(if set_up { Level::Act } else { Level::Ask })
}

/// The level of a conversation for a person, and when it was chosen.
pub async fn of(
    pool: &PgPool,
    context: &AuthContext,
    conversation: Option<&str>,
    by_itself: bool,
) -> Result<(Level, Option<DateTime<Utc>>), sqlx::Error> {
    let kept = match conversation {
        Some(conversation) => kept(pool, context, conversation).await?,
        None => None,
    };
    let starting = starting(pool, context).await?;
    let most = ceiling(context.role, fenced());
    let level = holds(kept.as_ref(), starting, most, by_itself, Utc::now());
    Ok((level, kept.map(|kept| kept.set_at)))
}

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PermissionQuery {
    /// The conversation to read. Without it, the starting level of the person.
    pub conversation_id: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PermissionChange {
    /// The conversation it holds for. Without it, the level the person starts from.
    #[serde(default)]
    pub conversation_id: Option<String>,
    /// `watch`, `ask`, `act` or `free`.
    pub level: String,
    /// `free` needs a second yes.
    #[serde(default)]
    pub confirmed: bool,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Permission {
    pub level: Level,
    /// When `free` ends, by the clock of the server.
    pub free_until: Option<DateTime<Utc>>,
    /// The level a new conversation of this person starts from.
    pub starting: Level,
    /// What this person may choose here.
    pub choices: Vec<Level>,
    /// This machine cannot close a chat in, so none works alone here.
    pub no_fence: bool,
}

fn conversation_name(value: Option<&str>) -> Result<Option<String>, ApiError> {
    let given = value.map(str::trim).filter(|value| !value.is_empty());
    let name = super::api::conversation_id(given);
    if given.is_some() && name.is_none() {
        return Err(ApiError::validation("Conversation not found"));
    }
    Ok(name)
}

async fn answer(
    pool: &PgPool,
    context: &AuthContext,
    conversation: Option<&str>,
) -> Result<Permission, sqlx::Error> {
    let (level, _) = of(pool, context, conversation, false).await?;
    let free_until = match conversation {
        Some(name) if level == Level::Free => {
            kept(pool, context, name).await?.and_then(|k| k.free_until)
        }
        _ => None,
    };
    let most = ceiling(context.role, fenced());
    let choices = LEVELS
        .into_iter()
        .filter(|level| *level <= most && (*level != Level::Free || conversation.is_some()))
        .collect();
    Ok(Permission {
        level,
        free_until,
        starting: starting(pool, context).await?.min(most),
        choices,
        no_fence: !fenced(),
    })
}

#[utoipa::path(
    get,
    path = "/api/v1/orchestrator/permission",
    tag = "orchestrator",
    params(PermissionQuery),
    responses(
        (status = 200, description = "How much Kepler does alone here", body = Permission),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 422, description = "No such conversation", body = ApiError)
    )
)]
pub async fn read_permission(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<PermissionQuery>,
) -> Result<Json<Permission>, ApiError> {
    let context = require_auth(&state, &headers).await?;
    let conversation = conversation_name(query.conversation_id.as_deref())?;
    answer(&state.db, &context, conversation.as_deref())
        .await
        .map(Json)
        .map_err(ApiError::internal)
}

#[utoipa::path(
    put,
    path = "/api/v1/orchestrator/permission",
    tag = "orchestrator",
    request_body = PermissionChange,
    responses(
        (status = 200, description = "The level that holds now", body = Permission),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "An agent asked, or the role does not allow this level", body = ApiError),
        (status = 409, description = "`free` was not confirmed", body = ApiError),
        (status = 422, description = "Unknown level or conversation, or `free` as a starting level", body = ApiError)
    )
)]
pub async fn change_permission(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(change): Json<PermissionChange>,
) -> Result<Json<Permission>, ApiError> {
    let context = require_auth(&state, &headers).await?;
    if crate::api::auth::is_agent(&headers) {
        return Err(ApiError::forbidden(
            "An agent never changes a permission level.",
        ));
    }
    let level = Level::named(change.level.trim())
        .ok_or_else(|| ApiError::validation("Choose watch, ask, act or free."))?;
    if level > ceiling(context.role, true) {
        return Err(ApiError::forbidden(
            "Your role does not allow this permission level.",
        ));
    }
    let most = ceiling(context.role, fenced());
    if level > most {
        return Err(ApiError::conflict(
            "This machine cannot close a chat in, so none works alone here. On Linux, install bubblewrap.",
        ));
    }
    let conversation = conversation_name(change.conversation_id.as_deref())?;
    match &conversation {
        Some(name) if !guards::conversation_open(&state, &context, name).await? => {
            return Err(ApiError::validation("Conversation not found"));
        }
        None if level == Level::Free => {
            return Err(ApiError::validation(
                "No brakes is chosen in one conversation, never as the level to start from.",
            ));
        }
        _ => {}
    }
    if level == Level::Free && !change.confirmed {
        return Err(ApiError::conflict(
            "Confirm that Kepler goes on without asking here for 8 hours.",
        ));
    }

    let name = conversation.as_deref().unwrap_or_default();
    let now = Utc::now();
    let held = kept(&state.db, &context, name)
        .await
        .map_err(ApiError::internal)?;
    let starting = starting(&state.db, &context)
        .await
        .map_err(ApiError::internal)?;
    let from = holds(held.as_ref(), starting, most, false, now);
    let (before, until) = if level == Level::Free {
        // Chosen again while it holds: it goes back to where it was before the first time.
        let before = match &held {
            Some(kept) if from == Level::Free => kept.before(),
            _ => from,
        };
        (Some(before.code()), Some(now + Duration::hours(FREE_HOURS)))
    } else {
        (None, None)
    };
    // Written first: a level never changes without a trace.
    crate::audit::append_audit(
        &state.db,
        context.organization.id,
        crate::audit::NewAudit {
            actor_user_id: Some(context.user.id),
            actor_email: context.user.email.clone(),
            actor_role: context.role.as_str().to_string(),
            action: "permission.change".to_string(),
            resource_type: "conversation".to_string(),
            resource_id: conversation.clone(),
            outcome: "success",
            details: format!("{} -> {}", from.code(), level.code()),
        },
    )
    .await
    .map_err(ApiError::internal)?;
    sqlx::query(
        "INSERT INTO permission_levels \
         (organization_id, user_id, conversation_id, level, level_before, free_until, set_at) \
         VALUES ($1, $2, $3, $4, $5, $6, $7) \
         ON CONFLICT (organization_id, user_id, conversation_id) DO UPDATE SET \
         level = EXCLUDED.level, level_before = EXCLUDED.level_before, \
         free_until = EXCLUDED.free_until, set_at = EXCLUDED.set_at",
    )
    .bind(context.organization.id)
    .bind(context.user.id)
    .bind(name)
    .bind(level.code())
    .bind(before)
    .bind(until)
    .bind(now)
    .execute(&state.db)
    .await
    .map_err(ApiError::internal)?;
    answer(&state.db, &context, conversation.as_deref())
        .await
        .map(Json)
        .map_err(ApiError::internal)
}

#[cfg(test)]
mod tests {
    use super::super::actions::OwnerMatter;
    use super::*;

    fn row(level: &str, before: Option<&str>, until: Option<DateTime<Utc>>) -> Kept {
        Kept {
            level: level.into(),
            level_before: before.map(Into::into),
            free_until: until,
            set_at: Utc::now(),
        }
    }

    fn all_actions() -> Vec<ServerAction> {
        let (project, branch, session) = ("A".to_string(), "b".to_string(), "s".to_string());
        vec![
            ServerAction::StopWorkers {
                project: project.clone(),
            },
            ServerAction::TellLead {
                project: project.clone(),
                text: "t".into(),
            },
            ServerAction::AskOwner {
                about: OwnerMatter::Money,
                title: "t".into(),
                text: String::new(),
            },
            ServerAction::MergeBranch {
                project: project.clone(),
                branch: branch.clone(),
            },
            ServerAction::DiscardBranch {
                project: project.clone(),
                branch,
            },
            ServerAction::Approve { title: "t".into() },
            ServerAction::Reject { title: "t".into() },
            ServerAction::SessionStart {
                cli: "codex".into(),
                project,
                prompt: None,
            },
            ServerAction::SessionSend {
                session: session.clone(),
                text: "t".into(),
            },
            ServerAction::SessionRead {
                session: session.clone(),
            },
            ServerAction::SessionKey {
                session: session.clone(),
                key: "y".into(),
            },
            ServerAction::SessionStop { session },
        ]
    }

    #[test]
    fn free_ends_after_eight_hours_and_goes_back() {
        let start = Utc::now();
        let kept = row(
            "free",
            Some("ask"),
            Some(start + Duration::hours(FREE_HOURS)),
        );
        let at = |hours, seconds| {
            let now = start + Duration::hours(hours) + Duration::seconds(seconds);
            holds(Some(&kept), Level::Act, Level::Free, false, now)
        };
        assert_eq!(at(7, 3599), Level::Free);
        assert_eq!(at(8, 0), Level::Ask);
        assert_eq!(row("free", Some("act"), None).at(start), Level::Act);
        // Whatever is written there, it never goes back to `free`.
        assert_eq!(row("free", Some("free"), None).at(start), Level::Act);
    }

    #[test]
    fn a_level_nobody_can_read_counts_as_ask() {
        assert_eq!(row("yolo", None, None).at(Utc::now()), Level::Ask);
        assert_eq!(Level::named("yolo"), None);
        assert!(!Level::read("").works_alone());
    }

    #[test]
    fn nobody_goes_above_the_role_and_nothing_that_starts_by_itself_is_free() {
        let now = Utc::now();
        let free = row("free", Some("act"), Some(now + Duration::hours(1)));
        let level =
            |role, by_itself| holds(Some(&free), Level::Act, ceiling(role, true), by_itself, now);
        assert_eq!(level(Role::Owner, false), Level::Free);
        assert_eq!(level(Role::Owner, true), Level::Act);
        assert_eq!(level(Role::Admin, false), Level::Act);
        assert_eq!(level(Role::Member, false), Level::Act);
        assert_eq!(level(Role::Viewer, false), Level::Watch);
        // Without a choice of its own the conversation follows the person.
        assert_eq!(holds(None, Level::Ask, Level::Free, false, now), Level::Ask);
    }

    #[test]
    fn a_chat_that_cannot_be_closed_in_asks() {
        assert_eq!(ceiling(Role::Owner, false), Level::Ask);
        assert_eq!(ceiling(Role::Viewer, false), Level::Watch);
        assert!(!ceiling(Role::Owner, false).works_alone());
    }

    #[test]
    fn the_fixed_limits_wait_for_a_person_also_without_brakes() {
        for action in all_actions() {
            let limit = matches!(
                action,
                ServerAction::AskOwner { .. }
                    | ServerAction::DiscardBranch { .. }
                    | ServerAction::Approve { .. }
                    | ServerAction::Reject { .. }
                    | ServerAction::SessionSend { .. }
                    | ServerAction::SessionKey { .. }
            );
            let expected = if limit { Verdict::Wait } else { Verdict::Run };
            assert_eq!(Level::Free.verdict(&action), expected, "{action:?}");
        }
    }

    #[test]
    fn ask_starts_nothing_and_watch_changes_nothing() {
        for action in all_actions() {
            let free_of_harm = matches!(
                action,
                ServerAction::SessionRead { .. }
                    | ServerAction::StopWorkers { .. }
                    | ServerAction::TellLead { .. }
            );
            let ask = Level::Ask.verdict(&action);
            assert_eq!(ask == Verdict::Run, free_of_harm, "{action:?}");
            assert_ne!(ask, Verdict::Refuse, "{action:?}");
            let watch = Level::Watch.verdict(&action);
            let reads = matches!(action, ServerAction::SessionRead { .. });
            assert_eq!(watch == Verdict::Run, reads, "{action:?}");
        }
    }

    #[test]
    fn act_merges_only_after_a_yes_and_free_does_not_ask_for_it() {
        for action in all_actions() {
            let merge = matches!(action, ServerAction::MergeBranch { .. });
            let same = Level::Act.verdict(&action) == Level::Free.verdict(&action);
            assert_eq!(same, !merge, "{action:?}");
        }
    }
}
