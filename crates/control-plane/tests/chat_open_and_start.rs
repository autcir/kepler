//! One sentence opens a project and gives its lead the work, one yes covers both, and the outcome comes back
//! to the conversation that asked.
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

    async fn choose(&self, token: &str, change: Value) -> u16 {
        let request = self.http.put(format!("{}{PATH}", self.url));
        let request = request.bearer_auth(token).json(&change);
        request.send().await.expect("put").status().as_u16()
    }

    async fn ask(&self, conversation: &str) {
        let request = self
            .http
            .post(format!("{}/api/v1/brain/stream", self.url))
            .bearer_auth(&self.token)
            .json(&json!({
                "prompt": "Open the shop and build the cart", "sessionId": conversation, "modelId": "claude:haiku"
            }));
        let _ = request.send().await.expect("ask").text().await;
    }

    /// The conversation once it has this many turns and the last one is over.
    async fn turns(&self, conversation: &str, count: usize) -> Vec<Value> {
        let path = format!("/api/v1/brain/stream/sessions/{conversation}/turns");
        for _ in 0..100 {
            let request = self.http.get(format!("{}{path}", self.url));
            let response = request.bearer_auth(&self.token).send().await.expect("get");
            let turns: Value = response.json().await.expect("turns");
            let turns = turns["turns"].as_array().cloned().unwrap_or_default();
            if turns.len() == count && turns.last().is_some_and(|turn| turn["state"] == "done") {
                return turns;
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        panic!("{conversation} never had {count} turns");
    }
}

#[tokio::test]
async fn one_yes_opens_the_project_and_starts_its_lead() {
    use std::os::unix::fs::PermissionsExt;
    let Ok(database_url) = std::env::var("KEPLER_TEST_DATABASE_URL") else {
        return;
    };
    let folder = std::env::temp_dir().join(format!("kepler-start-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&folder).expect("folder");
    let says = |text: String| {
        let event = json!({"type": "stream_event", "event": {"delta": {"type": "text_delta", "text": text}}});
        format!("{event}\n")
    };
    let open = json!({"do": "create_project", "name": "Shop", "agents": ["Frontend Engineering"]});
    let start = json!({"do": "tell_lead", "project": "Shop", "text": "Build the cart"});
    let both = says(format!("I open it.\nACTION: {open}\nACTION: {start}\n"));
    std::fs::write(folder.join("both"), both).expect("both");
    std::fs::write(folder.join("lead"), says("The cart is built.".into())).expect("lead");
    let cli = folder.join("claude");
    let script = format!(
        "#!/bin/sh\ncd '{}'\ncase \"$(cat)\" in *'From Kepler'*) cat lead;; *) cat both;; esac\n",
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
    let mut server = Server {
        http: reqwest::Client::new(),
        url,
        token: String::new(),
    };
    let account = json!({
        "email": format!("start-{}@example.invalid", Uuid::new_v4()),
        "password": "kepler-test-pass"
    });
    let registered = server.post("/api/v1/auth/register", account).await;
    server.token = registered["token"].as_str().expect("token").to_string();
    let me = server.token.clone();
    let talk = format!("kepler-{}", Uuid::new_v4().simple());
    let level = json!({"conversationId": talk, "level": "ask"});
    assert_eq!(server.choose(&me, level).await, 200);

    server.ask(&talk).await;
    let turns = server.turns(&talk, 2).await;
    let states = |turn: &Value| -> Vec<String> {
        let cards = turn["artifacts"].as_array().expect("cards").iter();
        cards
            .map(|card| card["actionState"].as_str().unwrap_or_default().to_string())
            .collect()
    };
    // The lead of a project that is not there yet waits for the same yes.
    assert_eq!(states(&turns[1]), ["pending", "pending"], "{}", turns[1]);

    let turn = turns[1]["id"].as_str().expect("turn");
    let path = format!("/api/v1/orchestrator/turns/{turn}/actions/0/confirm");
    let made = server.post(&path, json!({"decision": "confirm"})).await;
    assert_eq!(made["ok"], true, "{made}");

    let turns = server.turns(&talk, 3).await;
    assert_eq!(states(&turns[1]), ["done", "done"], "{}", turns[1]);
    assert_eq!(turns[2]["content"], "**Shop** \n\nThe cart is built.");
    std::fs::remove_dir_all(&folder).expect("clean");
}
