use std::collections::BTreeMap;

use chrono::Utc;
use serde::de::DeserializeOwned;
use serde_json::Value;
use sqlx::{PgPool, Row};
use uuid::Uuid;

use super::models::AgentRegistration;

const COLUMNS: &str = "id, organization_id, project_id, name, runtime, command, args, env, allowed_tools, disallowed_tools, model, enabled, created_at, updated_at";

#[derive(Clone)]
pub struct AgentStore {
    pool: PgPool,
}

impl AgentStore {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    #[allow(clippy::too_many_arguments)] // Store boundary mirrors the persisted columns.
    pub async fn create(
        &self,
        organization_id: Uuid,
        project_id: Option<Uuid>,
        name: String,
        runtime: String,
        command: String,
        args: Vec<String>,
        env: BTreeMap<String, String>,
        allowed_tools: Vec<String>,
        disallowed_tools: Vec<String>,
        model: Option<String>,
        enabled: bool,
    ) -> anyhow::Result<AgentRegistration> {
        let now = Utc::now();
        let agent = AgentRegistration {
            id: Uuid::new_v4(),
            organization_id,
            project_id,
            name,
            runtime,
            command,
            args,
            env,
            allowed_tools,
            disallowed_tools,
            model,
            enabled,
            created_at: now,
            updated_at: now,
        };

        sqlx::query(
            "INSERT INTO agent_registrations (id, organization_id, project_id, name, runtime, command, args, env, allowed_tools, disallowed_tools, model, enabled, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)",
        )
        .bind(agent.id)
        .bind(agent.organization_id)
        .bind(agent.project_id)
        .bind(&agent.name)
        .bind(&agent.runtime)
        .bind(&agent.command)
        .bind(serde_json::to_value(&agent.args)?)
        .bind(serde_json::to_value(&agent.env)?)
        .bind(serde_json::to_value(&agent.allowed_tools)?)
        .bind(serde_json::to_value(&agent.disallowed_tools)?)
        .bind(&agent.model)
        .bind(agent.enabled)
        .bind(agent.created_at)
        .bind(agent.updated_at)
        .execute(&self.pool)
        .await?;

        Ok(agent)
    }

    pub async fn list(
        &self,
        organization_id: Uuid,
        project_id: Option<Uuid>,
    ) -> anyhow::Result<Vec<AgentRegistration>> {
        let sql = format!(
            "SELECT {COLUMNS} FROM agent_registrations WHERE organization_id = $1 AND ($2::uuid IS NULL OR project_id = $2) ORDER BY name ASC"
        );
        let rows = sqlx::query(&sql)
            .bind(organization_id)
            .bind(project_id)
            .fetch_all(&self.pool)
            .await?;

        rows.into_iter().map(map_agent).collect()
    }

    pub async fn get(&self, agent_id: Uuid) -> anyhow::Result<Option<AgentRegistration>> {
        let sql = format!("SELECT {COLUMNS} FROM agent_registrations WHERE id = $1");
        let row = sqlx::query(&sql)
            .bind(agent_id)
            .fetch_optional(&self.pool)
            .await?;

        row.map(map_agent).transpose()
    }

    #[allow(clippy::too_many_arguments)] // Store boundary mirrors the persisted columns.
    pub async fn update(
        &self,
        agent_id: Uuid,
        command: Option<String>,
        args: Option<Vec<String>>,
        env: Option<BTreeMap<String, String>>,
        allowed_tools: Option<Vec<String>>,
        disallowed_tools: Option<Vec<String>>,
        model: Option<String>,
        enabled: Option<bool>,
    ) -> anyhow::Result<Option<AgentRegistration>> {
        let changed = sqlx::query(
            "UPDATE agent_registrations SET command = COALESCE($2, command), args = COALESCE($3, args), env = COALESCE($4, env), allowed_tools = COALESCE($5, allowed_tools), disallowed_tools = COALESCE($6, disallowed_tools), model = COALESCE($7, model), enabled = COALESCE($8, enabled), updated_at = $9 WHERE id = $1",
        )
        .bind(agent_id)
        .bind(command)
        .bind(args.map(|value| serde_json::to_value(value).ok()))
        .bind(env.map(|value| serde_json::to_value(value).ok()))
        .bind(allowed_tools.map(|value| serde_json::to_value(value).ok()))
        .bind(disallowed_tools.map(|value| serde_json::to_value(value).ok()))
        .bind(model)
        .bind(enabled)
        .bind(Utc::now())
        .execute(&self.pool)
        .await?
        .rows_affected();

        if changed == 0 {
            return Ok(None);
        }

        self.get(agent_id).await
    }

    pub async fn delete(&self, agent_id: Uuid) -> anyhow::Result<bool> {
        let changed = sqlx::query("DELETE FROM agent_registrations WHERE id = $1")
            .bind(agent_id)
            .execute(&self.pool)
            .await?
            .rows_affected();

        Ok(changed > 0)
    }
}

fn json_value<T: DeserializeOwned>(value: Value) -> anyhow::Result<T> {
    Ok(serde_json::from_value(value)?)
}

fn map_agent(row: sqlx::postgres::PgRow) -> anyhow::Result<AgentRegistration> {
    Ok(AgentRegistration {
        id: row.try_get(0)?,
        organization_id: row.try_get(1)?,
        project_id: row.try_get(2)?,
        name: row.try_get(3)?,
        runtime: row.try_get(4)?,
        command: row.try_get(5)?,
        args: json_value(row.try_get(6)?)?,
        env: json_value(row.try_get(7)?)?,
        allowed_tools: json_value(row.try_get(8)?)?,
        disallowed_tools: json_value(row.try_get(9)?)?,
        model: row.try_get(10)?,
        enabled: row.try_get(11)?,
        created_at: row.try_get(12)?,
        updated_at: row.try_get(13)?,
    })
}

#[cfg(test)]
mod tests {
    use crate::agents::models::CODEX_RUNTIME;

    #[test]
    fn codex_runtime_constant_is_stable() {
        assert_eq!(CODEX_RUNTIME, "codex");
    }
}
