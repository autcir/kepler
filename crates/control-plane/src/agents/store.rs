use std::collections::BTreeMap;

use chrono::Utc;
use serde::de::DeserializeOwned;
use serde_json::Value;
use sqlx::{PgPool, Row};
use uuid::Uuid;

use super::models::{AgentRegistration, AgentSessionEventRecord, AgentSessionRecord};

const COLUMNS: &str = "id, organization_id, project_id, name, runtime, command, args, env, allowed_tools, disallowed_tools, model, enabled, created_at, updated_at";
const SESSION_COLUMNS: &str = "id, organization_id, project_id, run_id, task_id, agent_registration_id, runtime, program, args, working_directory, status, pid, native_session_id, exit_code, created_at, ended_at, last_heartbeat_at";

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

    #[allow(clippy::too_many_arguments)]
    pub async fn create_session(
        &self,
        id: Uuid,
        organization_id: Uuid,
        project_id: Option<Uuid>,
        run_id: Option<Uuid>,
        task_id: Option<Uuid>,
        agent_registration_id: Option<Uuid>,
        runtime: String,
        program: String,
        args: Vec<String>,
        working_directory: Option<String>,
        status: String,
        pid: Option<i32>,
    ) -> anyhow::Result<AgentSessionRecord> {
        let now = Utc::now();
        let record = AgentSessionRecord {
            id,
            organization_id,
            project_id,
            run_id,
            task_id,
            agent_registration_id,
            runtime,
            program,
            args,
            working_directory,
            status,
            pid,
            native_session_id: None,
            exit_code: None,
            created_at: now,
            ended_at: None,
            last_heartbeat_at: now,
        };

        sqlx::query(
            "INSERT INTO agent_sessions (id, organization_id, project_id, run_id, task_id, agent_registration_id, runtime, program, args, working_directory, status, pid, created_at, last_heartbeat_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)",
        )
        .bind(record.id)
        .bind(record.organization_id)
        .bind(record.project_id)
        .bind(record.run_id)
        .bind(record.task_id)
        .bind(record.agent_registration_id)
        .bind(&record.runtime)
        .bind(&record.program)
        .bind(serde_json::to_value(&record.args)?)
        .bind(&record.working_directory)
        .bind(&record.status)
        .bind(record.pid)
        .bind(record.created_at)
        .bind(record.last_heartbeat_at)
        .execute(&self.pool)
        .await?;

        Ok(record)
    }

    pub async fn update_session_state(
        &self,
        session_id: Uuid,
        status: &str,
        native_session_id: Option<&str>,
        exit_code: Option<i32>,
        ended_at: Option<chrono::DateTime<Utc>>,
    ) -> anyhow::Result<()> {
        sqlx::query(
            "UPDATE agent_sessions SET status = $2, native_session_id = COALESCE($3, native_session_id), exit_code = COALESCE($4, exit_code), ended_at = COALESCE($5, ended_at), last_heartbeat_at = $6 WHERE id = $1",
        )
        .bind(session_id)
        .bind(status)
        .bind(native_session_id)
        .bind(exit_code)
        .bind(ended_at)
        .bind(Utc::now())
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn list_sessions(
        &self,
        organization_id: Uuid,
    ) -> anyhow::Result<Vec<AgentSessionRecord>> {
        let sql = format!(
            "SELECT {SESSION_COLUMNS} FROM agent_sessions WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 100"
        );
        let rows = sqlx::query(&sql)
            .bind(organization_id)
            .fetch_all(&self.pool)
            .await?;
        rows.into_iter().map(map_session).collect()
    }

    pub async fn get_session(
        &self,
        organization_id: Uuid,
        session_id: Uuid,
    ) -> anyhow::Result<Option<AgentSessionRecord>> {
        let sql = format!(
            "SELECT {SESSION_COLUMNS} FROM agent_sessions WHERE id = $1 AND organization_id = $2"
        );
        let row = sqlx::query(&sql)
            .bind(session_id)
            .bind(organization_id)
            .fetch_optional(&self.pool)
            .await?;
        row.map(map_session).transpose()
    }

    pub async fn append_session_event(
        &self,
        session_id: Uuid,
        stream: &str,
        kind: &str,
        payload: Value,
    ) -> anyhow::Result<i64> {
        let row = sqlx::query(
            "INSERT INTO agent_session_events (session_id, stream, kind, payload) VALUES ($1, $2, $3, $4) RETURNING id",
        )
        .bind(session_id)
        .bind(stream)
        .bind(kind)
        .bind(payload)
        .fetch_one(&self.pool)
        .await?;
        Ok(row.try_get(0)?)
    }

    pub async fn session_events_since(
        &self,
        session_id: Uuid,
        since_id: i64,
    ) -> anyhow::Result<Vec<AgentSessionEventRecord>> {
        let rows = sqlx::query(
            "SELECT id, session_id, stream, kind, payload, created_at FROM agent_session_events WHERE session_id = $1 AND id > $2 ORDER BY id ASC LIMIT 2000",
        )
        .bind(session_id)
        .bind(since_id)
        .fetch_all(&self.pool)
        .await?;

        rows.into_iter()
            .map(|row| {
                Ok(AgentSessionEventRecord {
                    id: row.try_get(0)?,
                    session_id: row.try_get(1)?,
                    stream: row.try_get(2)?,
                    kind: row.try_get(3)?,
                    payload: row.try_get(4)?,
                    created_at: row.try_get(5)?,
                })
            })
            .collect()
    }

    pub async fn recover_orphaned_sessions(&self) -> anyhow::Result<u64> {
        let now = Utc::now();
        let rows = sqlx::query(
            "UPDATE agent_sessions SET status = 'interrupted', ended_at = COALESCE(ended_at, $1), last_heartbeat_at = $1 WHERE status = 'running' RETURNING id",
        )
        .bind(now)
        .fetch_all(&self.pool)
        .await?;

        let count = rows.len() as u64;
        for row in rows {
            let session_id: Uuid = row.try_get(0)?;
            let _ = self
                .append_session_event(
                    session_id,
                    "system",
                    "recovery",
                    serde_json::json!({
                        "reason": "control_plane_restarted",
                        "recovered_at": now.to_rfc3339(),
                    }),
                )
                .await;
        }
        Ok(count)
    }

    pub async fn terminate_org_running_sessions(
        &self,
        organization_id: Uuid,
    ) -> anyhow::Result<Vec<Uuid>> {
        let now = Utc::now();
        let rows = sqlx::query(
            "UPDATE agent_sessions SET status = 'terminated', ended_at = COALESCE(ended_at, $2), last_heartbeat_at = $2 WHERE organization_id = $1 AND status = 'running' RETURNING id",
        )
        .bind(organization_id)
        .bind(now)
        .fetch_all(&self.pool)
        .await?;

        let mut ids = Vec::with_capacity(rows.len());
        for row in rows {
            let session_id: Uuid = row.try_get(0)?;
            let _ = self
                .append_session_event(
                    session_id,
                    "system",
                    "kill_switch",
                    serde_json::json!({ "terminated_at": now.to_rfc3339() }),
                )
                .await;
            ids.push(session_id);
        }
        Ok(ids)
    }
}

fn map_session(row: sqlx::postgres::PgRow) -> anyhow::Result<AgentSessionRecord> {
    Ok(AgentSessionRecord {
        id: row.try_get(0)?,
        organization_id: row.try_get(1)?,
        project_id: row.try_get(2)?,
        run_id: row.try_get(3)?,
        task_id: row.try_get(4)?,
        agent_registration_id: row.try_get(5)?,
        runtime: row.try_get(6)?,
        program: row.try_get(7)?,
        args: json_value(row.try_get(8)?)?,
        working_directory: row.try_get(9)?,
        status: row.try_get(10)?,
        pid: row.try_get(11)?,
        native_session_id: row.try_get(12)?,
        exit_code: row.try_get(13)?,
        created_at: row.try_get(14)?,
        ended_at: row.try_get(15)?,
        last_heartbeat_at: row.try_get(16)?,
    })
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
