use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    agents::AgentStore,
    auth::AuthStore,
    brain::BrainStore,
    domain::{CreateProjectRequest, Project},
    swarm::SwarmStore,
    workflow::WorkflowStore,
};

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub agents: AgentStore,
    pub swarm: SwarmStore,
    pub workflows: WorkflowStore,
    pub brain: BrainStore,
    pub auth: AuthStore,
}

impl AppState {
    pub async fn new(database_url: &str) -> anyhow::Result<Self> {
        let pool = PgPool::connect(database_url).await?;
        sqlx::migrate!("../../migrations").run(&pool).await?;

        Ok(Self {
            db: pool.clone(),
            agents: AgentStore::new(pool.clone()),
            swarm: SwarmStore::new(pool.clone()),
            workflows: WorkflowStore::new(pool.clone()),
            brain: BrainStore::new(pool.clone()),
            auth: AuthStore::new(pool),
        })
    }

    pub async fn create_project(
        &self,
        request: CreateProjectRequest,
        organization_id: Uuid,
    ) -> anyhow::Result<Project> {
        let project = Project {
            id: Uuid::new_v4(),
            organization_id,
            name: request.name,
            created_at: chrono::Utc::now(),
        };

        sqlx::query(
            "INSERT INTO projects (id, organization_id, name, created_at) VALUES ($1, $2, $3, $4)",
        )
        .bind(project.id)
        .bind(project.organization_id)
        .bind(&project.name)
        .bind(project.created_at)
        .execute(&self.db)
        .await?;

        Ok(project)
    }

    pub async fn list_projects(&self, organization_id: Uuid) -> anyhow::Result<Vec<Project>> {
        let projects = sqlx::query_as::<_, Project>(
            "SELECT id, organization_id, name, created_at FROM projects WHERE organization_id = $1 ORDER BY created_at DESC",
        )
        .bind(organization_id)
        .fetch_all(&self.db)
        .await?;

        Ok(projects)
    }
}
