//! A question asked where plans may start opens no run: a run without orders waits for ever, and Kepler,
//! the inbox and whoever updates the server read it as work that is still to be done.
//!
//! Runs only with `KEPLER_TEST_DATABASE_URL`. It is its own test binary because it points the process at a
//! stand-in for Claude Code.
#![cfg(unix)]

use kepler_control_plane::{api, state::AppState};
use serde_json::{json, Value};
use uuid::Uuid;

#[tokio::test]
async fn an_answer_without_orders_opens_no_run() {
    use std::os::unix::fs::PermissionsExt;
    let Ok(database_url) = std::env::var("KEPLER_TEST_DATABASE_URL") else {
        return;
    };
    let folder = std::env::temp_dir().join(format!("kepler-no-run-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&folder).expect("folder");
    let said = json!({"type": "stream_event", "event": {"delta": {"type": "text_delta", "text": "All is well."}}});
    std::fs::write(folder.join("said"), format!("{said}\n")).expect("said");
    let cli = folder.join("claude");
    let script = format!(
        "#!/bin/sh\ncat > /dev/null\ncat '{}/said'\n",
        folder.display()
    );
    std::fs::write(&cli, script).expect("cli");
    std::fs::set_permissions(&cli, std::fs::Permissions::from_mode(0o755)).expect("mode");
    std::env::set_var("KEPLER_CLAUDE_BIN", &cli);
    std::env::set_var("KEPLER_WORKER_FENCE", "off");

    let state = AppState::new(&database_url).await.expect("database");
    let router = api::router(state.clone()).with_state(state.clone());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind");
    let url = format!("http://{}", listener.local_addr().expect("address"));
    tokio::spawn(async move { axum::serve(listener, router).await.expect("serve") });
    let http = reqwest::Client::new();
    let post = |path: &str, token: String, body: Value| {
        let request = http.post(format!("{url}{path}")).bearer_auth(token);
        async move {
            let response = request.json(&body).send().await.expect("post");
            assert!(response.status().is_success(), "{response:?}");
            response.text().await.expect("text")
        }
    };
    let account = json!({
        "email": format!("no-run-{}@example.invalid", Uuid::new_v4()),
        "password": "kepler-test-pass"
    });
    let registered = post("/api/v1/auth/register", String::new(), account).await;
    let registered: Value = serde_json::from_str(&registered).expect("json");
    let token = registered["token"].as_str().expect("token").to_string();
    let organization: Uuid = registered["organization"]["id"]
        .as_str()
        .and_then(|id| id.parse().ok())
        .expect("organization");
    let project = post(
        "/api/v1/projects",
        token.clone(),
        json!({"name": "Asked only"}),
    )
    .await;
    let project: Value = serde_json::from_str(&project).expect("json");
    let project: Uuid = project["id"]
        .as_str()
        .and_then(|id| id.parse().ok())
        .expect("project");
    sqlx::query(
        "INSERT INTO repositories (organization_id, project_id, provider, owner, name, full_name, \
           url, index_status, local_path) \
         VALUES ($1, $2, 'local', 'me', 'asked', $3, 'https://example.com/asked', 'indexed', $4)",
    )
    .bind(organization)
    .bind(project)
    .bind(format!("me/asked-{project}"))
    .bind(folder.display().to_string())
    .execute(&state.db)
    .await
    .expect("repository");

    let conversation = format!("stream-{}", Uuid::new_v4().simple());
    let heard = post(
        "/api/v1/brain/stream",
        token,
        json!({
            "prompt": "How are things?", "sessionId": conversation, "modelId": "claude:haiku",
            "projectId": project, "mode": "execute"
        }),
    )
    .await;
    assert!(heard.contains("All is well."), "{heard}");
    let runs: i64 = sqlx::query_scalar("SELECT count(*) FROM runs WHERE project_id = $1")
        .bind(project)
        .fetch_one(&state.db)
        .await
        .expect("runs");
    assert_eq!(runs, 0, "a question is not a run");
    std::fs::remove_dir_all(&folder).expect("cleanup");
}
