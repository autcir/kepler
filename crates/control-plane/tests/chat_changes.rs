//! Kepler opens a project and fills it from the chat over every project, against the real server and with no
//! page open: the case of a request by voice.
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
                "prompt": "Set up the shop", "sessionId": conversation, "modelId": "claude:haiku"
            }));
        let _ = request.send().await.expect("ask").text().await;
    }

    /// The cards of the last answer: what the server did with its actions, and the answer they belong to.
    async fn cards(&self, conversation: &str) -> (String, Vec<Value>) {
        for _ in 0..100 {
            let path = format!("/api/v1/brain/stream/sessions/{conversation}/turns");
            let request = self.http.get(format!("{}{path}", self.url));
            let response = request.bearer_auth(&self.token).send().await.expect("get");
            let turns: Value = response.json().await.expect("turns");
            let last = turns["turns"].as_array().and_then(|turns| turns.last());
            if let Some(last) = last.filter(|turn| turn["state"] == "done") {
                let cards = last["artifacts"].as_array().cloned().unwrap_or_default();
                return (last["id"].as_str().expect("id").to_string(), cards);
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        panic!("no answer in {conversation}");
    }
}

#[tokio::test]
async fn kepler_sets_up_a_project_with_no_page_open() {
    use std::os::unix::fs::PermissionsExt;
    let Ok(database_url) = std::env::var("KEPLER_TEST_DATABASE_URL") else {
        return;
    };
    let folder = std::env::temp_dir().join(format!("kepler-changes-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&folder).expect("folder");
    let lines: String = [
        json!({"do": "create_project", "name": "Shop", "agents": ["Frontend Engineering"]}),
        json!({"do": "add_note", "project": "Shop", "for": "project", "title": "Aim", "text": "Sell shoes"}),
        json!({"do": "add_goal", "project": "Shop", "title": "First sale"}),
        json!({"do": "add_task", "project": "Shop", "title": "Cart", "goal": "First sale", "agent": "Frontend Engineering"}),
        json!({"do": "move_task", "project": "Shop", "title": "Cart", "status": "in_progress"}),
        json!({"do": "edit_note", "project": "Shop", "title": "Aim", "add": "Only online"}),
    ]
    .iter()
    .map(|action| format!("ACTION: {action}\n"))
    .collect();
    let said = json!({"type": "stream_event", "event": {"delta": {"type": "text_delta", "text": format!("Done.\n{lines}")}}});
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
    let mut server = Server {
        http: reqwest::Client::new(),
        url,
        token: String::new(),
    };
    let account = json!({
        "email": format!("changes-{}@example.invalid", Uuid::new_v4()),
        "password": "kepler-test-pass"
    });
    let registered = server.post("/api/v1/auth/register", account).await;
    server.token = registered["token"].as_str().expect("token").to_string();
    let organization: Uuid = registered["organization"]["id"]
        .as_str()
        .expect("organization")
        .parse()
        .expect("uuid");
    let me = server.token.clone();
    let projects = || async {
        let count = sqlx::query_scalar::<_, i64>(
            "SELECT count(*) FROM projects WHERE organization_id = $1 AND name = 'Shop'",
        );
        let count = count.bind(organization).fetch_one(&state.db).await;
        count.expect("projects")
    };
    let state_of = |card: &Value| card["actionState"].as_str().unwrap_or("").to_string();
    let talk = format!("kepler-{}", Uuid::new_v4().simple());
    let level = |level: &str| json!({"conversationId": talk, "level": level});

    // Who only watches changes nothing.
    assert_eq!(server.choose(&me, level("watch")).await, 200);
    server.ask(&talk).await;
    let (_, cards) = server.cards(&talk).await;
    assert_eq!(cards.iter().map(state_of).collect::<Vec<_>>(), ["failed"]);
    assert_eq!(projects().await, 0);

    // Where Kepler asks, one yes covers the list the owner has read.
    assert_eq!(server.choose(&me, level("ask")).await, 200);
    server.ask(&talk).await;
    let (turn, cards) = server.cards(&talk).await;
    assert_eq!(cards.iter().map(state_of).collect::<Vec<_>>(), ["pending"]);
    let read = cards[0]["summary"].as_str().expect("what is asked");
    assert!(
        read.contains("Create the project Shop") && read.contains("Sell shoes"),
        "{read}"
    );
    assert_eq!(projects().await, 0);
    let path = format!("/api/v1/orchestrator/turns/{turn}/actions/0/confirm");
    let made = server.post(&path, json!({"decision": "confirm"})).await;
    assert_eq!(made["ok"], true, "{made}");

    let (goal, status, assigned): (Option<String>, String, bool) = sqlx::query_as(
        "SELECT g.title, c.status, c.assignee_agent_id IS NOT NULL FROM project_task_cards c \
         JOIN projects p ON p.id = c.project_id LEFT JOIN project_goals g ON g.id = c.goal_id \
         WHERE p.organization_id = $1 AND c.title = 'Cart'",
    )
    .bind(organization)
    .fetch_one(&state.db)
    .await
    .expect("card");
    assert_eq!(goal.as_deref(), Some("First sale"));
    assert_eq!((status.as_str(), assigned), ("in_progress", true));
    let project: Uuid =
        sqlx::query_scalar("SELECT id FROM projects WHERE organization_id = $1 AND name = 'Shop'")
            .bind(organization)
            .fetch_one(&state.db)
            .await
            .expect("project");
    let notes = server
        .http
        .get(format!(
            "{}/api/v1/projects/{project}/brain-notes",
            server.url
        ))
        .bearer_auth(&me)
        .send()
        .await
        .expect("notes");
    let notes: Value = notes.json().await.expect("notes");
    let note = notes["notes"]
        .as_array()
        .and_then(|notes| notes.iter().find(|note| note["title"] == "Aim"));
    assert_eq!(note.expect("note")["content"], "Sell shoes\n\nOnly online");

    // The same answer again makes nothing twice, and says that the project is there.
    assert_eq!(server.choose(&me, level("act")).await, 200);
    server.ask(&talk).await;
    let (_, cards) = server.cards(&talk).await;
    assert_eq!(cards.iter().map(state_of).collect::<Vec<_>>(), ["failed"]);
    let told = cards[0]["summary"].as_str().expect("outcome");
    assert!(told.contains("already exists"), "{told}");
    assert_eq!(projects().await, 1);
    let twice: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM project_task_cards WHERE project_id = $1 AND title = 'Cart'",
    )
    .bind(project)
    .fetch_one(&state.db)
    .await
    .expect("cards");
    assert_eq!(twice, 1);
    std::fs::remove_dir_all(&folder).expect("clean");
}
