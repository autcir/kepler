//! What the key of an agent opens. A CLI that works alone gets one for its turn, and it can send any request with
//! it, not only those its tools list: the rest is refused here, whatever a handler would answer.

use axum::{
    body::Body,
    extract::Request,
    http::Method,
    middleware::Next,
    response::{IntoResponse, Response},
};

use crate::error::ApiError;

/// What it reads: the work and what is known about it.
const READS: [&str; 28] = [
    "agent-catalog",
    "agent-places",
    "agents",
    "audit-logs",
    "autonomous",
    "boards",
    "brain",
    "decisions",
    "doctrine",
    "goals",
    "governor",
    "health",
    "herdr",
    "knowledge",
    "lessons",
    "memory",
    "model-routes",
    "orchestrator",
    "plan",
    "project-folders",
    "projects",
    "repositories",
    "roadmap",
    "skills",
    "swarm",
    "team",
    "teamswarm",
    "verticals",
];

/// What it writes: notes, lessons, cards, goals and proofs. `*` is one part of the path. Nothing here deletes,
/// merges, decides for a person, opens a program or writes to one.
const WRITES: [(&str, &str); 28] = [
    ("POST", "goals"),
    ("PATCH", "goals/*"),
    ("POST", "brain/entries"),
    ("PATCH", "brain/entries/*"),
    ("POST", "knowledge/cross-repo-impact"),
    ("POST", "knowledge/impact"),
    ("POST", "knowledge/rank"),
    ("POST", "memory"),
    ("POST", "memory/recall"),
    ("POST", "model-routes/resolve"),
    ("POST", "project-folders"),
    ("PUT", "project-folders/place"),
    ("POST", "projects/*/brain-notes"),
    ("PATCH", "projects/*/brain-notes/*"),
    ("POST", "projects/*/lessons"),
    ("POST", "projects/*/memories"),
    ("POST", "roadmap"),
    ("POST", "roadmap/alive"),
    ("POST", "roadmap/*/take"),
    ("POST", "roadmap/*/leave"),
    ("POST", "roadmap/*/step"),
    ("POST", "roadmap/*/close"),
    ("POST", "runs/*/orders/validate"),
    ("POST", "skills/select"),
    ("POST", "tasks"),
    ("PATCH", "tasks/*"),
    ("POST", "tasks/*/evidence"),
    ("POST", "tasks/*/move"),
];

fn same(shape: &str, path: &str) -> bool {
    let (mut shape, mut path) = (shape.split('/'), path.split('/'));
    loop {
        match (shape.next(), path.next()) {
            (None, None) => return true,
            (Some("*"), Some(part)) if !part.is_empty() => {}
            (Some(wanted), Some(part)) if wanted == part => {}
            _ => return false,
        }
    }
}

fn opens(method: &Method, path: &str) -> bool {
    let Some(path) = path.strip_prefix("/api/v1/") else {
        return matches!(*method, Method::GET) && matches!(path, "/health" | "/ready");
    };
    if matches!(*method, Method::GET | Method::HEAD) {
        let mut parts = path.split('/');
        return match (parts.next().unwrap_or_default(), parts.next()) {
            // Not the files, the searches and the terminals beside them.
            ("workspace", part) => part == Some("worktrees"),
            ("runs" | "tasks", _) => true,
            (first, _) => READS.contains(&first),
        };
    }
    WRITES
        .iter()
        .any(|(allowed, shape)| *allowed == method.as_str() && same(shape, path))
}

pub(crate) async fn agent_scope(request: Request<Body>, next: Next) -> Response {
    if super::auth::is_agent(request.headers()) && !opens(request.method(), request.uri().path()) {
        return ApiError::forbidden("The key of an agent does not open this: a person does it.")
            .into_response();
    }
    next.run(request).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_agent_reads_the_work_and_writes_notes_and_cards() {
        let id = "0b9d6f7e-2f2c-4c53-9a31-4a8a6a0f1c11";
        for (method, path) in [
            (Method::GET, "goals".to_string()),
            (Method::GET, "workspace/worktrees".into()),
            (Method::POST, "tasks".into()),
            (Method::PATCH, format!("tasks/{id}")),
            (Method::POST, format!("projects/{id}/lessons")),
            (Method::PUT, "project-folders/place".into()),
            (Method::GET, "roadmap".into()),
            (Method::POST, format!("roadmap/{id}/take")),
            (Method::POST, format!("roadmap/{id}/close")),
        ] {
            assert!(
                opens(&method, &format!("/api/v1/{path}")),
                "{method} {path}"
            );
        }
    }

    #[test]
    fn money_deletions_keys_programs_and_the_yes_of_a_person_are_closed() {
        let id = "0b9d6f7e-2f2c-4c53-9a31-4a8a6a0f1c11";
        for (method, path) in [
            (Method::POST, "billing/checkout".to_string()),
            (Method::GET, "billing".into()),
            (Method::POST, "cloud/servers".into()),
            (Method::GET, "cloud/servers".into()),
            (Method::GET, "integrations".into()),
            (Method::DELETE, format!("projects/{id}")),
            (Method::DELETE, format!("tasks/{id}")),
            (Method::DELETE, format!("project-folders/{id}")),
            (Method::DELETE, "workspace/worktrees".into()),
            (Method::POST, "workspace/worktrees/merge".into()),
            (Method::POST, "workspace/pty/sessions".into()),
            (Method::GET, "workspace/pty/sessions".into()),
            (Method::GET, "workspace/file".into()),
            (Method::POST, "terminals".into()),
            (Method::POST, format!("autonomous/herdr/sessions/{id}/send")),
            (Method::POST, format!("agents/sessions/{id}/input")),
            (Method::POST, "repositories/attach-local".into()),
            (Method::PUT, "orchestrator/permission".into()),
            (
                Method::POST,
                format!("orchestrator/turns/{id}/actions/0/confirm"),
            ),
            (Method::POST, "auth/register".into()),
            (Method::POST, "roadmap/import".into()),
            (Method::POST, format!("roadmap/{id}/tick")),
            (Method::GET, "account/export".into()),
            (Method::POST, "tasks//move".into()),
        ] {
            assert!(
                !opens(&method, &format!("/api/v1/{path}")),
                "{method} {path}"
            );
        }
    }
}
