//! Folders of the list of projects, over HTTP against PostgreSQL: two levels, nothing lost when one goes, and no
//! way into the folders of somebody else. Runs only with KEPLER_TEST_DATABASE_URL.

use kepler_control_plane::{api, auth_delegated, state::AppState};
use reqwest::{Method, StatusCode};
use serde_json::{json, Value};
use uuid::Uuid;

struct Desk {
    url: String,
    http: reqwest::Client,
    /// The person, and an agent Kepler started for them.
    owner: String,
    agent: String,
}

impl Desk {
    async fn open() -> Option<Desk> {
        let database = std::env::var("KEPLER_TEST_DATABASE_URL").ok()?;
        let state = AppState::new(&database).await.expect("database");
        let router = api::router(state.clone()).with_state(state);
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind");
        let url = format!("http://{}", listener.local_addr().expect("address"));
        tokio::spawn(async move { axum::serve(listener, router).await.expect("serve") });
        let http = reqwest::Client::new();
        let made: Value = http
            .post(format!("{url}/api/v1/auth/register"))
            .json(&json!({
                "email": format!("folders-{}@example.com", Uuid::new_v4()),
                "password": "kepler-test-pass",
            }))
            .send()
            .await
            .expect("register")
            .json()
            .await
            .expect("session");
        let id = |value: &Value| -> Uuid { value.as_str().expect("id").parse().expect("uuid") };
        let agent = auth_delegated::mint(
            id(&made["user"]["id"]),
            id(&made["organization"]["id"]),
            chrono::Utc::now().timestamp(),
            600,
        );
        Some(Desk {
            url,
            http,
            owner: made["token"].as_str().expect("token").into(),
            agent,
        })
    }

    async fn call(
        &self,
        token: &str,
        method: Method,
        path: &str,
        body: Value,
    ) -> (StatusCode, Value) {
        let mut request = self
            .http
            .request(method, format!("{}/api/v1{path}", self.url))
            .bearer_auth(token);
        if !body.is_null() {
            request = request.json(&body);
        }
        let response = request.send().await.expect("request");
        let status = response.status();
        (status, response.json().await.unwrap_or(Value::Null))
    }

    async fn project(&self, name: &str) -> String {
        let (status, made) = self
            .call(
                &self.owner,
                Method::POST,
                "/projects",
                json!({ "name": name }),
            )
            .await;
        assert_eq!(status, StatusCode::CREATED, "{made}");
        made["project"]["id"].as_str().expect("project").into()
    }

    async fn folder(&self, name: &str, parent: Option<&str>) -> String {
        let body = json!({ "name": name, "parentId": parent });
        let (status, all) = self
            .call(&self.owner, Method::POST, "/project-folders", body)
            .await;
        assert_eq!(status, StatusCode::CREATED, "{all}");
        named(&all, name)["id"].as_str().expect("folder").into()
    }

    async fn place(
        &self,
        token: &str,
        projects: &[&str],
        folder: Option<&str>,
    ) -> (StatusCode, Value) {
        let body = json!({ "projectIds": projects, "folderId": folder });
        self.call(token, Method::PUT, "/project-folders/place", body)
            .await
    }
}

fn named<'a>(all: &'a Value, name: &str) -> &'a Value {
    let folders = all["folders"].as_array().expect("folders");
    let found = folders.iter().find(|folder| folder["name"] == name);
    found.unwrap_or_else(|| panic!("no folder {name} in {all}"))
}

#[tokio::test]
async fn a_folder_that_goes_leaves_its_projects_where_it_was() {
    let Some(desk) = Desk::open().await else {
        return;
    };
    let (one, two) = (desk.project("One").await, desk.project("Two").await);
    let games = desk.folder("Games", None).await;
    let space = desk.folder("Space", Some(&games)).await;
    let (status, all) = desk.place(&desk.owner, &[&one, &two], Some(&space)).await;
    assert_eq!(status, StatusCode::OK, "{all}");
    assert_eq!(named(&all, "Space")["projectIds"], json!([one, two]));

    let third = json!({ "name": "Deeper", "parentId": space });
    let (status, _) = desk
        .call(&desk.owner, Method::POST, "/project-folders", third)
        .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    let sites = desk.folder("Sites", None).await;
    let into = json!({ "parentId": sites });
    let (status, _) = desk
        .call(
            &desk.owner,
            Method::PATCH,
            &format!("/project-folders/{games}"),
            into,
        )
        .await;
    assert_eq!(
        status,
        StatusCode::UNPROCESSABLE_ENTITY,
        "it holds a folder"
    );

    let path = format!("/project-folders/{space}");
    let (status, _) = desk
        .call(&desk.agent, Method::DELETE, &path, Value::Null)
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, all) = desk
        .call(&desk.owner, Method::DELETE, &path, Value::Null)
        .await;
    assert_eq!(status, StatusCode::OK, "{all}");
    assert_eq!(named(&all, "Games")["projectIds"], json!([one, two]));

    let path = format!("/project-folders/{games}");
    desk.call(&desk.owner, Method::DELETE, &path, Value::Null)
        .await;
    let (_, projects) = desk
        .call(&desk.owner, Method::GET, "/projects", Value::Null)
        .await;
    assert_eq!(projects["projects"].as_array().map(Vec::len), Some(2));
}

#[tokio::test]
async fn folders_keep_their_order_and_their_new_name() {
    let Some(desk) = Desk::open().await else {
        return;
    };
    for name in ["A", "B", "C"] {
        desk.folder(name, None).await;
    }
    let (_, all) = desk
        .call(&desk.owner, Method::GET, "/project-folders", Value::Null)
        .await;
    let last = named(&all, "C")["id"].as_str().expect("id").to_string();
    let change = json!({ "name": "  Third   one ", "position": 0 });
    let (status, all) = desk
        .call(
            &desk.owner,
            Method::PATCH,
            &format!("/project-folders/{last}"),
            change,
        )
        .await;
    assert_eq!(status, StatusCode::OK, "{all}");
    let folders = all["folders"].as_array().expect("folders");
    let names: Vec<_> = folders.iter().map(|folder| &folder["name"]).collect();
    assert_eq!(names, ["Third one", "A", "B"]);
}

#[tokio::test]
async fn nobody_reaches_the_folders_of_another_or_a_private_project() {
    let (Some(desk), Some(other)) = (Desk::open().await, Desk::open().await) else {
        return;
    };
    let mine = desk.project("Mine alone").await;
    let theirs = other.project("Theirs").await;
    let folder = desk.folder("Private things", None).await;
    let (status, _) = desk.place(&desk.owner, &[&mine], Some(&folder)).await;
    assert_eq!(status, StatusCode::OK);
    let path = format!("/projects/{mine}");
    desk.call(
        &desk.owner,
        Method::PATCH,
        &path,
        json!({ "private": true }),
    )
    .await;

    let (_, seen) = desk
        .call(&desk.agent, Method::GET, "/project-folders", Value::Null)
        .await;
    assert_eq!(named(&seen, "Private things")["projectIds"], json!([]));
    let (status, _) = desk.place(&desk.agent, &[&mine], None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let (status, _) = other.place(&other.owner, &[&theirs], Some(&folder)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, _) = desk.place(&desk.owner, &[&mine, &theirs], None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (_, all) = desk
        .call(&desk.owner, Method::GET, "/project-folders", Value::Null)
        .await;
    assert_eq!(
        named(&all, "Private things")["projectIds"],
        json!([mine]),
        "all or none"
    );
}
