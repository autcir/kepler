//! Folders for the list of projects: a folder, and folders inside it, no deeper.
//!
//! A folder is a way to find a project. It moves nothing on the disk, gives no right to anybody, and when it goes
//! what was inside comes out to where the folder was.

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::{get, patch, put},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    api::{auth::is_agent, guards},
    error::ApiError,
    state::AppState,
};

const NAME_AT_MOST: usize = 60;
const TOO_DEEP: &str = "A folder inside another holds projects, not more folders.";

#[derive(Debug, Serialize, ToSchema)]
pub struct ProjectFolder {
    pub id: Uuid,
    pub name: String,
    /// The folder it is in. Nothing means it is at the top.
    #[serde(rename = "parentId")]
    pub parent_id: Option<Uuid>,
    pub position: i32,
    /// The projects in it that the caller can see.
    #[serde(rename = "projectIds")]
    pub project_ids: Vec<Uuid>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ProjectFoldersResponse {
    pub folders: Vec<ProjectFolder>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateFolderPayload {
    pub name: String,
    /// The folder to make it in.
    #[serde(default, rename = "parentId")]
    pub parent_id: Option<Uuid>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateFolderPayload {
    #[serde(default)]
    pub name: Option<String>,
    /// The folder to put it in; empty takes it to the top.
    #[serde(default, rename = "parentId")]
    pub parent_id: Option<String>,
    /// Its place among the folders beside it, from 0.
    #[serde(default)]
    pub position: Option<i32>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct PlaceProjectsPayload {
    #[serde(rename = "projectIds")]
    pub project_ids: Vec<Uuid>,
    /// Nothing takes them out of their folder.
    #[serde(default, rename = "folderId")]
    pub folder_id: Option<Uuid>,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/api/v1/project-folders",
            get(list_project_folders).post(create_project_folder),
        )
        .route("/api/v1/project-folders/place", put(place_projects))
        .route(
            "/api/v1/project-folders/{folder_id}",
            patch(update_project_folder).delete(delete_project_folder),
        )
}

fn clean_name(raw: &str) -> Result<String, ApiError> {
    let name = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() || name.chars().count() > NAME_AT_MOST || name.contains(char::is_control) {
        return Err(ApiError::validation(
            "A folder needs a name of at most 60 letters.",
        ));
    }
    Ok(name)
}

/// The rows of one organization, held until the change is written: two changes at once cannot make a folder too deep.
async fn hold(db: &mut sqlx::PgConnection, organization: Uuid) -> Result<(), ApiError> {
    sqlx::query("SELECT id FROM organizations WHERE id = $1 FOR UPDATE")
        .bind(organization)
        .execute(db)
        .await
        .map_err(ApiError::internal)?;
    Ok(())
}

/// The parent of a folder of this organization.
async fn parent_of(
    db: &mut sqlx::PgConnection,
    organization: Uuid,
    folder: Uuid,
) -> Result<Option<Uuid>, ApiError> {
    sqlx::query_scalar::<_, Option<Uuid>>(
        "SELECT parent_id FROM project_folders WHERE id = $1 AND organization_id = $2",
    )
    .bind(folder)
    .bind(organization)
    .fetch_optional(db)
    .await
    .map_err(ApiError::internal)?
    .ok_or_else(|| ApiError::not_found("No such folder."))
}

/// A folder as it is kept: id, name, parent, position, projects.
type Row = (Uuid, String, Option<Uuid>, i32, Vec<Uuid>);

async fn read(
    state: &AppState,
    context: &crate::auth::AuthContext,
) -> Result<Json<ProjectFoldersResponse>, ApiError> {
    let visible = guards::visible_projects(state, context).await?;
    let rows: Vec<Row> = sqlx::query_as(
        "SELECT f.id, f.name, f.parent_id, f.position, \
           COALESCE((SELECT array_agg(p.id ORDER BY lower(p.name)) FROM projects p \
                     WHERE p.folder_id = f.id AND p.organization_id = $1), '{}') \
         FROM project_folders f WHERE f.organization_id = $1 ORDER BY f.position, lower(f.name)",
    )
    .bind(context.organization.id)
    .fetch_all(&state.db)
    .await
    .map_err(ApiError::internal)?;
    let folders = rows
        .into_iter()
        .map(|(id, name, parent_id, position, mut project_ids)| {
            project_ids.retain(|project| visible.sees(Some(*project)));
            ProjectFolder {
                id,
                name,
                parent_id,
                position,
                project_ids,
            }
        })
        .collect();
    Ok(Json(ProjectFoldersResponse { folders }))
}

/// The folders of the list of projects, with what is in each.
#[utoipa::path(
    get,
    path = "/api/v1/project-folders",
    tag = "projects",
    responses(
        (status = 200, description = "The folders", body = ProjectFoldersResponse),
        (status = 401, description = "Not signed in", body = ApiError),
    )
)]
pub async fn list_project_folders(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<ProjectFoldersResponse>, ApiError> {
    let context = guards::require_auth_context(&state, &headers).await?;
    read(&state, &context).await
}

/// Makes a folder, at the top or inside another one.
#[utoipa::path(
    post,
    path = "/api/v1/project-folders",
    tag = "projects",
    request_body = CreateFolderPayload,
    responses(
        (status = 201, description = "The folders, with the new one", body = ProjectFoldersResponse),
        (status = 401, description = "Not signed in", body = ApiError),
        (status = 403, description = "A viewer cannot", body = ApiError),
        (status = 404, description = "No such parent folder", body = ApiError),
        (status = 422, description = "No name, or too deep", body = ApiError),
    )
)]
pub async fn create_project_folder(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateFolderPayload>,
) -> Result<(StatusCode, Json<ProjectFoldersResponse>), ApiError> {
    let context = guards::require_writer(&state, &headers).await?;
    let organization = context.organization.id;
    let name = clean_name(&payload.name)?;
    let mut tx = state.db.begin().await.map_err(ApiError::internal)?;
    hold(&mut tx, organization).await?;
    if let Some(parent) = payload.parent_id {
        if parent_of(&mut tx, organization, parent).await?.is_some() {
            return Err(ApiError::validation(TOO_DEEP));
        }
    }
    sqlx::query(
        "INSERT INTO project_folders (id, organization_id, parent_id, name, position) \
         SELECT $1, $2, $3, $4, COALESCE(max(position) + 1, 0) FROM project_folders \
         WHERE organization_id = $2 AND parent_id IS NOT DISTINCT FROM $3",
    )
    .bind(Uuid::new_v4())
    .bind(organization)
    .bind(payload.parent_id)
    .bind(&name)
    .execute(&mut *tx)
    .await
    .map_err(ApiError::internal)?;
    tx.commit().await.map_err(ApiError::internal)?;
    Ok((StatusCode::CREATED, read(&state, &context).await?))
}

/// Renames a folder, puts it inside another one, or changes its place.
#[utoipa::path(
    patch,
    path = "/api/v1/project-folders/{folder_id}",
    tag = "projects",
    params(("folder_id" = Uuid, Path, description = "Folder identifier")),
    request_body = UpdateFolderPayload,
    responses(
        (status = 200, description = "The folders, changed", body = ProjectFoldersResponse),
        (status = 401, description = "Not signed in", body = ApiError),
        (status = 403, description = "A viewer cannot", body = ApiError),
        (status = 404, description = "No such folder", body = ApiError),
        (status = 422, description = "No name, or too deep", body = ApiError),
    )
)]
pub async fn update_project_folder(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(folder_id): Path<Uuid>,
    Json(payload): Json<UpdateFolderPayload>,
) -> Result<Json<ProjectFoldersResponse>, ApiError> {
    let context = guards::require_writer(&state, &headers).await?;
    let organization = context.organization.id;
    let name = payload.name.as_deref().map(clean_name).transpose()?;
    let mut tx = state.db.begin().await.map_err(ApiError::internal)?;
    hold(&mut tx, organization).await?;
    let mut parent = parent_of(&mut tx, organization, folder_id).await?;
    if let Some(wanted) = payload.parent_id.as_deref().map(str::trim) {
        parent = if wanted.is_empty() {
            None
        } else {
            let wanted: Uuid = wanted
                .parse()
                .map_err(|_| ApiError::validation("parentId is not a folder."))?;
            let deeper = parent_of(&mut tx, organization, wanted).await?.is_some();
            let has_folders: bool = sqlx::query_scalar(
                "SELECT EXISTS (SELECT 1 FROM project_folders WHERE parent_id = $1)",
            )
            .bind(folder_id)
            .fetch_one(&mut *tx)
            .await
            .map_err(ApiError::internal)?;
            if deeper || has_folders || wanted == folder_id {
                return Err(ApiError::validation(TOO_DEEP));
            }
            Some(wanted)
        };
    }
    sqlx::query(
        "UPDATE project_folders SET name = COALESCE($2, name), parent_id = $3 WHERE id = $1",
    )
    .bind(folder_id)
    .bind(name)
    .bind(parent)
    .execute(&mut *tx)
    .await
    .map_err(ApiError::internal)?;
    if let Some(position) = payload.position {
        // Every folder beside it gets its number again, so that the order asked is the order seen.
        let mut beside: Vec<Uuid> = sqlx::query_scalar(
            "SELECT id FROM project_folders WHERE organization_id = $1 \
               AND parent_id IS NOT DISTINCT FROM $2 AND id <> $3 ORDER BY position, lower(name)",
        )
        .bind(organization)
        .bind(parent)
        .bind(folder_id)
        .fetch_all(&mut *tx)
        .await
        .map_err(ApiError::internal)?;
        let at = usize::try_from(position).unwrap_or(0).min(beside.len());
        beside.insert(at, folder_id);
        sqlx::query(
            "UPDATE project_folders f SET position = o.place::int - 1 \
             FROM unnest($1::uuid[]) WITH ORDINALITY AS o(id, place) WHERE f.id = o.id",
        )
        .bind(&beside)
        .execute(&mut *tx)
        .await
        .map_err(ApiError::internal)?;
    }
    tx.commit().await.map_err(ApiError::internal)?;
    read(&state, &context).await
}

/// Puts projects in a folder, or takes them out. All of them, or none.
#[utoipa::path(
    put,
    path = "/api/v1/project-folders/place",
    tag = "projects",
    request_body = PlaceProjectsPayload,
    responses(
        (status = 200, description = "The folders, changed", body = ProjectFoldersResponse),
        (status = 401, description = "Not signed in", body = ApiError),
        (status = 403, description = "A viewer cannot", body = ApiError),
        (status = 404, description = "No such folder or project", body = ApiError),
    )
)]
pub async fn place_projects(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<PlaceProjectsPayload>,
) -> Result<Json<ProjectFoldersResponse>, ApiError> {
    let context = guards::require_writer(&state, &headers).await?;
    let organization = context.organization.id;
    let visible = guards::visible_projects(&state, &context).await?;
    let mut projects = payload.project_ids;
    projects.sort_unstable();
    projects.dedup();
    if !projects.iter().all(|project| visible.sees(Some(*project))) {
        return Err(ApiError::not_found("No such project."));
    }
    let mut tx = state.db.begin().await.map_err(ApiError::internal)?;
    hold(&mut tx, organization).await?;
    if let Some(folder) = payload.folder_id {
        parent_of(&mut tx, organization, folder).await?;
    }
    let placed = sqlx::query(
        "UPDATE projects SET folder_id = $1 WHERE id = ANY($2) AND organization_id = $3",
    )
    .bind(payload.folder_id)
    .bind(&projects)
    .bind(organization)
    .execute(&mut *tx)
    .await
    .map_err(ApiError::internal)?
    .rows_affected();
    if placed != projects.len() as u64 {
        return Err(ApiError::not_found("No such project."));
    }
    tx.commit().await.map_err(ApiError::internal)?;
    read(&state, &context).await
}

/// Takes a folder away. Its projects and its folders stay, where the folder was.
#[utoipa::path(
    delete,
    path = "/api/v1/project-folders/{folder_id}",
    tag = "projects",
    params(("folder_id" = Uuid, Path, description = "Folder identifier")),
    responses(
        (status = 200, description = "The folders that are left", body = ProjectFoldersResponse),
        (status = 401, description = "Not signed in", body = ApiError),
        (status = 403, description = "Only a person can", body = ApiError),
        (status = 404, description = "No such folder", body = ApiError),
    )
)]
pub async fn delete_project_folder(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(folder_id): Path<Uuid>,
) -> Result<Json<ProjectFoldersResponse>, ApiError> {
    let context = guards::require_writer(&state, &headers).await?;
    if is_agent(&headers) {
        return Err(ApiError::forbidden("Only a person takes a folder away."));
    }
    let mut tx = state.db.begin().await.map_err(ApiError::internal)?;
    hold(&mut tx, context.organization.id).await?;
    let parent = parent_of(&mut tx, context.organization.id, folder_id).await?;
    for change in [
        "UPDATE projects SET folder_id = $2 WHERE folder_id = $1",
        "UPDATE project_folders SET parent_id = $2 WHERE parent_id = $1",
    ] {
        sqlx::query(change)
            .bind(folder_id)
            .bind(parent)
            .execute(&mut *tx)
            .await
            .map_err(ApiError::internal)?;
    }
    sqlx::query("DELETE FROM project_folders WHERE id = $1")
        .bind(folder_id)
        .execute(&mut *tx)
        .await
        .map_err(ApiError::internal)?;
    tx.commit().await.map_err(ApiError::internal)?;
    read(&state, &context).await
}
