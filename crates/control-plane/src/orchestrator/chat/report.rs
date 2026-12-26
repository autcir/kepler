//! The outcome comes back to where the owner asked.
//!
//! Kepler gives the lead of a project its part of a request, and the lead works in its own conversation.
//! When that work ends, or the lead answers without starting any, the conversation that asked gets one
//! message with what came out: nobody has to go and look. The message is written here and not by a model,
//! so it says only what the database knows.

use sqlx::PgPool;
use uuid::Uuid;

use super::store;
use crate::state::AppState;

/// Characters kept of the reason an order did not pass, and of what a lead said.
const REASON: usize = 220;
const SAID: usize = 1200;

/// Remembers that this conversation waits for the lead of the project.
pub async fn asked(
    pool: &PgPool,
    organization_id: Uuid,
    project_id: Uuid,
    conversation: &str,
) -> Result<Uuid, sqlx::Error> {
    let id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO lead_requests (id, organization_id, project_id, conversation_id) VALUES ($1, $2, $3, $4)",
    )
    .bind(id)
    .bind(organization_id)
    .bind(project_id)
    .bind(conversation)
    .execute(pool)
    .await?;
    Ok(id)
}

/// The lead did not get the request, and the answer said so already.
pub async fn forget(pool: &PgPool, id: Uuid) {
    let gone = sqlx::query("DELETE FROM lead_requests WHERE id = $1").bind(id);
    if let Err(error) = gone.execute(pool).await {
        tracing::warn!(%error, "a request that reached no lead still waits");
    }
}

/// The lead ended an answer. While its orders are at work the outcome is theirs; otherwise what it said is
/// the outcome. An older run that never started says nothing about this request.
pub async fn lead_answered(state: &AppState, organization_id: Uuid, project_id: Uuid) {
    let said: Result<Option<String>, sqlx::Error> = sqlx::query_scalar(
        "SELECT t.content FROM orchestrator_turns t \
         WHERE t.conversation_id = $1 AND t.organization_id = $2 AND t.role = 'assistant' \
           AND NOT EXISTS (SELECT 1 FROM runs r WHERE r.project_id = $3 AND r.status IN ('queued', 'executing') \
             AND r.created_at >= (SELECT min(asked_at) FROM lead_requests WHERE project_id = $3 AND told_at IS NULL)) \
         ORDER BY t.created_at DESC LIMIT 1",
    )
    .bind(project_id.to_string())
    .bind(organization_id)
    .bind(project_id)
    .fetch_optional(&state.db)
    .await;
    match said {
        Ok(Some(said)) => tell(state, organization_id, project_id, |_| words(&said)).await,
        Ok(None) => {}
        Err(error) => tracing::warn!(%error, %project_id, "the answer of a lead was not told"),
    }
}

/// Where the last work of these runs is: the branch, and why it is not safe when it is not. A sign and a
/// name, so it reads the same in the language of the owner.
fn place(payload: &serde_json::Value) -> String {
    let branch = payload["branch"].as_str();
    let reason = payload["reason"]
        .as_str()
        .map(|text| one_line(text, REASON));
    match (branch, reason) {
        (Some(branch), None) => format!("→ `{branch}`"),
        (Some(branch), Some(reason)) => format!("→ `{branch}` ({reason})"),
        (None, reason) => format!("→ ✗ {}", reason.unwrap_or_default()),
    }
}

/// The orders of the project ended and nobody sends them back: what passed and what did not.
pub async fn work_ended(state: &AppState, organization_id: Uuid, project_id: Uuid) {
    let orders: Result<Vec<Order>, sqlx::Error> = sqlx::query_as(
        "SELECT t.title, t.status, COALESCE(t.result_summary, '') AS reason, r.created_at, \
           r.id = (SELECT id FROM runs WHERE project_id = $1 ORDER BY created_at DESC LIMIT 1) AS last \
         FROM tasks t JOIN runs r ON r.id = t.run_id \
         WHERE r.project_id = $1 AND r.created_at >= \
           (SELECT min(asked_at) FROM lead_requests WHERE project_id = $1 AND told_at IS NULL) \
         ORDER BY t.created_at",
    )
    .bind(project_id)
    .fetch_all(&state.db)
    .await;
    let saved: Result<Option<serde_json::Value>, sqlx::Error> = sqlx::query_scalar(
        "SELECT e.payload FROM events e JOIN runs r ON r.id = e.run_id \
         WHERE r.project_id = $1 AND e.kind = 'work_saved' AND r.created_at >= \
           (SELECT min(asked_at) FROM lead_requests WHERE project_id = $1 AND told_at IS NULL) \
         ORDER BY e.id DESC LIMIT 1",
    )
    .bind(project_id)
    .fetch_optional(&state.db)
    .await;
    let saved = saved.unwrap_or_else(|error| {
        tracing::warn!(%error, %project_id, "the place of the work was not told");
        None
    });
    match orders {
        Ok(orders) => {
            tell(state, organization_id, project_id, |since| {
                let told = outcome(orders.iter().filter(|order| order.created_at >= since))?;
                Some(match &saved {
                    Some(saved) => format!("{told}\n\n{}", place(saved)),
                    None => told,
                })
            })
            .await
        }
        Err(error) => tracing::warn!(%error, %project_id, "the outcome of the work was not told"),
    }
}

#[derive(Debug, sqlx::FromRow)]
struct Order {
    title: String,
    status: String,
    reason: String,
    created_at: chrono::DateTime<chrono::Utc>,
    /// It belongs to the last run: one that failed before was sent back, and its new order is there.
    last: bool,
}

/// Writes one message in every conversation that waits for this project.
async fn tell(
    state: &AppState,
    organization_id: Uuid,
    project_id: Uuid,
    message: impl Fn(chrono::DateTime<chrono::Utc>) -> Option<String>,
) {
    let waiting: Result<Vec<(String, chrono::DateTime<chrono::Utc>, String)>, sqlx::Error> =
        sqlx::query_as(
            "WITH told AS (UPDATE lead_requests SET told_at = now() \
               WHERE project_id = $1 AND organization_id = $2 AND told_at IS NULL \
               RETURNING conversation_id, asked_at) \
             SELECT told.conversation_id, min(told.asked_at), (SELECT name FROM projects WHERE id = $1) \
             FROM told GROUP BY told.conversation_id",
        )
        .bind(project_id)
        .bind(organization_id)
        .fetch_all(&state.db)
        .await;
    let waiting = match waiting {
        Ok(waiting) => waiting,
        Err(error) => {
            tracing::warn!(%error, %project_id, "the conversations that wait were not read");
            return;
        }
    };
    for (conversation, since, project) in waiting {
        let Some(message) = message(since) else {
            continue;
        };
        let text = format!("**{project}** {message}");
        if let Err(error) = write(state, organization_id, &conversation, &text).await {
            tracing::warn!(%error, %conversation, "the outcome was not written where it was asked");
        }
    }
    state
        .realtime
        .changed(organization_id, Some(project_id), "chat_answered");
}

async fn write(
    state: &AppState,
    organization_id: Uuid,
    conversation: &str,
    text: &str,
) -> anyhow::Result<()> {
    let agent = state.agents.ensure_orchestrator(organization_id).await?;
    let last: Option<(Option<Uuid>, bool)> = sqlx::query_as(
        "SELECT project_id, owner_rules FROM orchestrator_turns \
         WHERE conversation_id = $1 AND organization_id = $2 ORDER BY created_at DESC LIMIT 1",
    )
    .bind(conversation)
    .bind(organization_id)
    .fetch_optional(&state.db)
    .await?;
    // A conversation that was deleted meanwhile does not come back with this message alone.
    let Some((project_id, owner_rules)) = last else {
        return Ok(());
    };
    let turn = store::create_turn(
        &state.db,
        Uuid::new_v4(),
        organization_id,
        project_id,
        None,
        agent.id,
        "assistant",
        text,
        chrono::Utc::now(),
        owner_rules,
    )
    .await?;
    store::set_conversation(&state.db, turn.id, conversation).await?;
    let done = serde_json::json!({ "turn_id": turn.id });
    store::append_event(&state.db, turn.id, "done", &done).await?;
    Ok(())
}

/// `2/2` and one line for each order. The titles are in the words of the owner.
fn outcome<'a>(orders: impl Iterator<Item = &'a Order>) -> Option<String> {
    let mut lines = Vec::new();
    let mut passed = 0;
    for order in orders {
        let title = one_line(&order.title, REASON);
        if order.status == "done" {
            passed += 1;
            lines.push(format!("- ✓ {title}"));
        } else if order.last {
            let reason = one_line(&order.reason, REASON);
            lines.push(format!("- ✗ {title} ({reason})"));
        }
    }
    (!lines.is_empty()).then(|| format!("{passed}/{}\n\n{}", lines.len(), lines.join("\n")))
}

/// What the lead said, without its orders and its actions: here they would be read as Kepler's own.
fn words(said: &str) -> Option<String> {
    let mut fenced = false;
    let kept: Vec<&str> = said
        .lines()
        .filter(|line| {
            let fence = line.trim_start().starts_with("```");
            fenced ^= fence;
            !fence && !fenced && !line.contains("ACTION:")
        })
        .collect();
    let kept = kept.join("\n");
    let kept = kept.trim();
    // The end of an answer says how things stand, so a long one loses its beginning, by whole lines.
    let end = match kept.char_indices().rev().nth(SAID) {
        Some((at, _)) => kept[at..]
            .split_once('\n')
            .map_or(&kept[at..], |(_, rest)| rest),
        None => kept,
    };
    (!end.trim().is_empty()).then(|| format!("\n\n{}", end.trim()))
}

fn one_line(text: &str, longest: usize) -> String {
    let text = text.replace("ACTION:", " ");
    let line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if line.chars().count() <= longest {
        return line;
    }
    let short: String = line.chars().take(longest).collect();
    format!("{}…", short.trim_end())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_outcome_counts_what_passed_and_says_why_the_rest_did_not() {
        let order = |title: &str, status: &str, reason: &str, last: bool| Order {
            title: title.into(),
            status: status.into(),
            reason: reason.into(),
            created_at: chrono::Utc::now(),
            last,
        };
        let orders = [
            order("a multiplies", "done", "", false),
            order("b squares", "failed", "sent back", false),
            order(
                "b squares, corrected",
                "failed",
                "the check\nACTION: {}",
                true,
            ),
        ];
        assert_eq!(
            outcome(orders.iter()).expect("text"),
            "1/2\n\n- ✓ a multiplies\n- ✗ b squares, corrected (the check {})"
        );
        assert_eq!(outcome([].iter()), None);
    }

    #[test]
    fn the_outcome_says_on_which_branch_the_work_is_and_why_it_is_not_safe() {
        let said = |payload: serde_json::Value| place(&payload);
        assert_eq!(
            said(serde_json::json!({ "branch": "dev", "reason": null })),
            "→ `dev`"
        );
        assert_eq!(
            said(serde_json::json!({ "branch": "dev", "reason": "No remote." })),
            "→ `dev` (No remote.)"
        );
        assert_eq!(
            said(serde_json::json!({ "branch": null, "reason": "The folder has other changes." })),
            "→ ✗ The folder has other changes."
        );
    }

    #[test]
    fn what_a_lead_said_comes_without_its_orders_and_actions() {
        let said = "Done.\n```\n---\nGOAL: x\n```\nACTION: {\"do\":\"launch\"}\nOne thing waits.";
        assert_eq!(words(said).as_deref(), Some("\n\nDone.\nOne thing waits."));
        assert_eq!(words("```\nonly an order\n```"), None);
        let long = format!("{}\nThe end.", "word ".repeat(400));
        assert_eq!(words(&long).as_deref(), Some("\n\nThe end."));
    }
}
