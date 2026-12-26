//! The four permission levels, against the real server: who may choose one, how long it lasts, and what the
//! model can do under it.
//!
//! Runs only with `KEPLER_TEST_DATABASE_URL`. It is its own test binary because it points the process at a
//! stand-in for Claude Code.
#![cfg(unix)]

use std::time::Duration;

use kepler_control_plane::{api, state::AppState};
use serde_json::{json, Value};
use uuid::Uuid;

const PATH: &str = "/api/v1/orchestrator/permission";

struct Server {
    http: reqwest::Client,
    url: String,
    token: String,
}

impl Server {
    async fn post(&self, path: &str, body: Value) -> Value {
        let request = self.http.post(format!("{}{path}", self.url));
        let request = request.bearer_auth(&self.token).json(&body);
        let response = request.send().await.expect("post");
        assert!(response.status().is_success(), "{path}: {response:?}");
        response.json().await.expect("json")
    }

    async fn level(&self, conversation: &str) -> Value {
        let request = self
            .http
            .get(format!("{}{PATH}?conversation_id={conversation}", self.url));
        let response = request.bearer_auth(&self.token).send().await.expect("get");
        response.json().await.expect("json")
    }

    async fn choose(&self, token: &str, change: Value) -> u16 {
        let request = self.http.put(format!("{}{PATH}", self.url));
        let request = request.bearer_auth(token).json(&change);
        request.send().await.expect("put").status().as_u16()
    }

    async fn ask(&self, conversation: &str, project: &str) {
        let request = self
            .http
            .post(format!("{}/api/v1/brain/stream", self.url))
            .bearer_auth(&self.token)
            .json(&json!({
                "prompt": "Tidy up", "sessionId": conversation, "projectId": project,
                "modelId": "claude:haiku", "direct": true
            }));
        let _ = request.send().await.expect("ask").text().await;
    }

    /// What came of the actions of the last answer.
    async fn actions(&self, conversation: &str) -> Vec<String> {
        for _ in 0..100 {
            let path = format!("/api/v1/brain/stream/sessions/{conversation}/turns");
            let request = self.http.get(format!("{}{path}", self.url));
            let response = request.bearer_auth(&self.token).send().await.expect("get");
            let turns: Value = response.json().await.expect("turns");
            let last = turns["turns"].as_array().and_then(|turns| turns.last());
            if let Some(last) = last.filter(|turn| turn["state"] == "done") {
                let cards = last["artifacts"].as_array().cloned().unwrap_or_default();
                let state = |card: &Value| card["actionState"].as_str().unwrap_or("").to_string();
                return cards.iter().map(state).collect();
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        panic!("no answer in {conversation}");
    }
}

#[tokio::test]
async fn the_server_keeps_the_level_and_applies_it() {
    use std::os::unix::fs::PermissionsExt;
    let Ok(database_url) = std::env::var("KEPLER_TEST_DATABASE_URL") else {
        return;
    };
    let folder = std::env::temp_dir().join(format!("kepler-levels-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&folder).expect("folder");
    let branch = |what: &str| json!({"do": what, "project": "Alpha", "branch": "work/none"});
    let said = json!({"type": "stream_event", "event": {"delta": {"type": "text_delta", "text":
        format!("Done.\nACTION: {}\nACTION: {}\n", branch("merge_branch"), branch("discard_branch"))}}});
    std::fs::write(folder.join("said"), format!("{said}\n")).expect("said");
    let cli = folder.join("claude");
    std::fs::write(
        &cli,
        format!(
            "#!/bin/sh\ncat > /dev/null\ncat '{}/said'\n",
            folder.display()
        ),
    )
    .expect("cli");
    std::fs::set_permissions(&cli, std::fs::Permissions::from_mode(0o755)).expect("mode");
    std::env::set_var("KEPLER_CLAUDE_BIN", &cli);
    // The CLI here is a script of this test. The fence has its own test, in the tool server.
    std::env::set_var("KEPLER_WORKER_FENCE", "off");

    let state = AppState::new(&database_url).await.expect("database");
    let router = api::router(state.clone()).with_state(state.clone());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind");
    let url = format!("http://{}", listener.local_addr().expect("address"));
    tokio::spawn(async move { axum::serve(listener, router).await.expect("serve") });
    let mut server = Server {
        http: reqwest::Client::new(),
        url,
        token: String::new(),
    };
    let account = json!({
        "email": format!("levels-{}@example.invalid", Uuid::new_v4()),
        "password": "kepler-test-pass"
    });
    let registered = server.post("/api/v1/auth/register", account).await;
    server.token = registered["token"].as_str().expect("token").to_string();
    let id = |kind: &str| -> Uuid {
        let found = registered[kind]["id"].as_str().expect("id");
        found.parse().expect("uuid")
    };
    let (person, organization) = (id("user"), id("organization"));
    let made = server
        .post("/api/v1/projects", json!({"name": "Alpha"}))
        .await;
    let project = made["project"]["id"].as_str().or(made["id"].as_str());
    let project = project.expect("project").to_string();

    let one = format!("one-{}", Uuid::new_v4().simple());
    let other = format!("other-{}", Uuid::new_v4().simple());
    let me = server.token.clone();
    let change = |conversation: &str, level: &str, confirmed: bool| json!({"conversationId": conversation, "level": level, "confirmed": confirmed});
    // The test database may be new, and then this person set the server up. The start is chosen here.
    assert_eq!(server.choose(&me, json!({"level": "ask"})).await, 200);

    // Who may choose what.
    let agent = kepler_control_plane::auth_delegated::mint(
        person,
        organization,
        chrono::Utc::now().timestamp(),
        600,
    );
    assert_eq!(server.choose(&agent, change(&one, "act", true)).await, 403);
    assert_eq!(
        server.choose(&agent, change(&one, "watch", true)).await,
        403
    );
    assert_eq!(server.choose(&me, change(&one, "yolo", true)).await, 422);
    assert_eq!(server.choose(&me, change(&one, "free", false)).await, 409);
    let as_start = json!({"level": "free", "confirmed": true});
    assert_eq!(server.choose(&me, as_start).await, 422);
    assert_eq!(server.level(&one).await["level"], "ask");
    let role = |role: &'static str| {
        sqlx::query("UPDATE memberships SET role = $2 WHERE user_id = $1")
            .bind(person)
            .bind(role)
            .execute(&state.db)
    };
    role("member").await.expect("member");
    assert_eq!(server.choose(&me, change(&one, "free", true)).await, 403);
    role("owner").await.expect("owner");

    // One conversation has no brakes, and the other did not move.
    assert_eq!(server.choose(&me, change(&one, "free", true)).await, 200);
    let free = server.level(&one).await;
    assert_eq!(free["level"], "free", "{free}");
    let until = free["freeUntil"].as_str().expect("until");
    let until = chrono::DateTime::parse_from_rfc3339(until).expect("time");
    let left = until
        .signed_duration_since(chrono::Utc::now())
        .num_minutes();
    assert!((478..=480).contains(&left), "{left}");
    assert_eq!(server.level(&other).await["level"], "ask");

    // Without brakes the merge runs (and fails: there is no such branch), and the deletion waits.
    server.ask(&one, &project).await;
    assert_eq!(server.actions(&one).await, ["failed", "pending"]);
    // With ask both wait, and with watch both are refused.
    server.ask(&other, &project).await;
    assert_eq!(server.actions(&other).await, ["pending", "pending"]);
    assert_eq!(
        server.choose(&me, change(&other, "watch", false)).await,
        200
    );
    server.ask(&other, &project).await;
    assert_eq!(server.actions(&other).await, ["failed", "failed"]);

    // Eight hours later it is where it was before.
    sqlx::query("UPDATE permission_levels SET free_until = now() WHERE user_id = $1 AND conversation_id = $2")
        .bind(person)
        .bind(&one)
        .execute(&state.db)
        .await
        .expect("later");
    let ended = server.level(&one).await;
    assert_eq!(ended["level"], "ask", "{ended}");
    assert_eq!(ended["freeUntil"], Value::Null);

    // Every change left its trace, and the refused ones changed nothing.
    let traces: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM audit_events WHERE organization_id = $1 AND action = 'permission.change'",
    )
    .bind(organization)
    .fetch_one(&state.db)
    .await
    .expect("traces");
    assert_eq!(traces, 3);
    std::fs::remove_dir_all(&folder).expect("clean");
}
