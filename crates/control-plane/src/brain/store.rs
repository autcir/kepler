use chrono::Utc;
use sqlx::{PgPool, Row};
use uuid::Uuid;

use super::models::{
    BrainSearchResult, Decision, Lesson, OrganizationBrainEntry, OrganizationBrainSearchResult,
};

const DECISION_STATUSES: [&str; 4] = ["proposed", "accepted", "superseded", "rejected"];
const LESSON_STATUSES: [&str; 4] = ["pending", "verified", "rejected", "superseded"];
const ORGANIZATION_ENTRY_KINDS: [&str; 6] = [
    "policy", "standard", "decision", "lesson", "context", "runbook",
];
const ORGANIZATION_ENTRY_STATUSES: [&str; 4] = ["draft", "active", "superseded", "archived"];

const DECISION_COLUMNS: &str = "id, project_id, title, status, context, decision, consequences, alternatives, created_by, version, created_at, updated_at";
const DECISION_COLUMNS_ALIASED: &str = "d.id, d.project_id, d.title, d.status, d.context, d.decision, d.consequences, d.alternatives, d.created_by, d.version, d.created_at, d.updated_at";
const LESSON_COLUMNS: &str = "id, project_id, statement, evidence, root_cause, remediation, regression_test, status, version, reviewer, created_at, updated_at";
const LESSON_COLUMNS_ALIASED: &str = "l.id, l.project_id, l.statement, l.evidence, l.root_cause, l.remediation, l.regression_test, l.status, l.version, l.reviewer, l.created_at, l.updated_at";
const ORGANIZATION_ENTRY_COLUMNS: &str = "id, organization_id, project_id, kind, title, content, tags, status, version, supersedes_id, created_by, created_at, updated_at";

fn has_text(value: Option<&str>) -> bool {
    value.map(|text| !text.trim().is_empty()).unwrap_or(false)
}

#[derive(Clone)]
pub struct BrainStore {
    pool: PgPool,
}

impl BrainStore {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    #[allow(clippy::too_many_arguments)] // Store boundary mirrors the persisted columns.
    pub async fn create_decision(
        &self,
        project_id: Uuid,
        title: String,
        context: String,
        decision: String,
        consequences: String,
        alternatives: String,
        created_by: String,
    ) -> anyhow::Result<Decision> {
        let now = Utc::now();
        let record = Decision {
            id: Uuid::new_v4(),
            project_id,
            title,
            status: "proposed".into(),
            context,
            decision,
            consequences,
            alternatives,
            created_by,
            version: 1,
            created_at: now,
            updated_at: now,
        };

        sqlx::query(
            "INSERT INTO decisions (id, project_id, title, status, context, decision, consequences, alternatives, created_by, version, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)",
        )
        .bind(record.id)
        .bind(record.project_id)
        .bind(&record.title)
        .bind(&record.status)
        .bind(&record.context)
        .bind(&record.decision)
        .bind(&record.consequences)
        .bind(&record.alternatives)
        .bind(&record.created_by)
        .bind(record.version as i32)
        .bind(record.created_at)
        .bind(record.updated_at)
        .execute(&self.pool)
        .await?;

        Ok(record)
    }

    pub async fn list_decisions(
        &self,
        project_id: Uuid,
        status: Option<String>,
    ) -> anyhow::Result<Vec<Decision>> {
        let sql = format!(
            "SELECT {DECISION_COLUMNS} FROM decisions WHERE project_id = $1 AND ($2::text IS NULL OR status = $2) ORDER BY created_at DESC"
        );
        let rows = sqlx::query(&sql)
            .bind(project_id)
            .bind(status)
            .fetch_all(&self.pool)
            .await?;

        rows.into_iter().map(map_decision).collect()
    }

    pub async fn update_decision_status(
        &self,
        decision_id: Uuid,
        status: String,
    ) -> anyhow::Result<Option<Decision>> {
        if !DECISION_STATUSES.contains(&status.as_str()) {
            anyhow::bail!("invalid decision status: {status}");
        }

        let changed =
            sqlx::query("UPDATE decisions SET status = $1, updated_at = $2 WHERE id = $3")
                .bind(&status)
                .bind(Utc::now())
                .bind(decision_id)
                .execute(&self.pool)
                .await?
                .rows_affected();

        if changed == 0 {
            return Ok(None);
        }

        let sql = format!("SELECT {DECISION_COLUMNS} FROM decisions WHERE id = $1");
        let row = sqlx::query(&sql)
            .bind(decision_id)
            .fetch_optional(&self.pool)
            .await?;

        row.map(map_decision).transpose()
    }

    pub async fn create_lesson(
        &self,
        project_id: Uuid,
        statement: String,
        evidence: String,
        root_cause: String,
        remediation: String,
        regression_test: Option<String>,
    ) -> anyhow::Result<Lesson> {
        let now = Utc::now();
        let lesson = Lesson {
            id: Uuid::new_v4(),
            project_id,
            statement,
            evidence,
            root_cause,
            remediation,
            regression_test,
            status: "pending".into(),
            version: 1,
            reviewer: None,
            created_at: now,
            updated_at: now,
        };

        sqlx::query(
            "INSERT INTO lessons (id, project_id, statement, evidence, root_cause, remediation, regression_test, status, version, reviewer, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)",
        )
        .bind(lesson.id)
        .bind(lesson.project_id)
        .bind(&lesson.statement)
        .bind(&lesson.evidence)
        .bind(&lesson.root_cause)
        .bind(&lesson.remediation)
        .bind(&lesson.regression_test)
        .bind(&lesson.status)
        .bind(lesson.version as i32)
        .bind(&lesson.reviewer)
        .bind(lesson.created_at)
        .bind(lesson.updated_at)
        .execute(&self.pool)
        .await?;

        Ok(lesson)
    }

    pub async fn list_lessons(
        &self,
        project_id: Uuid,
        status: Option<String>,
    ) -> anyhow::Result<Vec<Lesson>> {
        let sql = format!(
            "SELECT {LESSON_COLUMNS} FROM lessons WHERE project_id = $1 AND ($2::text IS NULL OR status = $2) ORDER BY created_at DESC"
        );
        let rows = sqlx::query(&sql)
            .bind(project_id)
            .bind(status)
            .fetch_all(&self.pool)
            .await?;

        rows.into_iter().map(map_lesson).collect()
    }

    pub async fn get_lesson(&self, lesson_id: Uuid) -> anyhow::Result<Option<Lesson>> {
        let sql = format!("SELECT {LESSON_COLUMNS} FROM lessons WHERE id = $1");
        let row = sqlx::query(&sql)
            .bind(lesson_id)
            .fetch_optional(&self.pool)
            .await?;

        row.map(map_lesson).transpose()
    }

    pub async fn update_lesson_status(
        &self,
        lesson_id: Uuid,
        status: String,
        reviewer: Option<String>,
    ) -> anyhow::Result<Option<Lesson>> {
        if !LESSON_STATUSES.contains(&status.as_str()) {
            anyhow::bail!("invalid lesson status: {status}");
        }

        let Some(existing) = self.get_lesson(lesson_id).await? else {
            return Ok(None);
        };

        if status == "verified" {
            if existing.status != "pending" {
                anyhow::bail!("only a pending lesson can be verified");
            }

            if !has_text(reviewer.as_deref()) {
                anyhow::bail!("a verified lesson requires a reviewer");
            }

            if !has_text(existing.regression_test.as_deref()) {
                anyhow::bail!("a verified lesson requires a regression test");
            }
        }

        if status == "superseded" && existing.status != "verified" {
            anyhow::bail!("only a verified lesson can be superseded");
        }

        sqlx::query(
            "UPDATE lessons SET status = $1, reviewer = COALESCE($2, reviewer), updated_at = $3 WHERE id = $4",
        )
        .bind(&status)
        .bind(&reviewer)
        .bind(Utc::now())
        .bind(lesson_id)
        .execute(&self.pool)
        .await?;

        self.get_lesson(lesson_id).await
    }

    pub async fn search(
        &self,
        project_id: Uuid,
        query: Option<String>,
    ) -> anyhow::Result<BrainSearchResult> {
        let pattern = format!("%{}%", query.unwrap_or_default());

        let decision_sql = format!(
            "SELECT {DECISION_COLUMNS} FROM decisions WHERE project_id = $1 AND status IN ('accepted', 'superseded') AND (title ILIKE $2 OR context ILIKE $2 OR decision ILIKE $2 OR consequences ILIKE $2) ORDER BY updated_at DESC"
        );
        let decisions = sqlx::query(&decision_sql)
            .bind(project_id)
            .bind(&pattern)
            .fetch_all(&self.pool)
            .await?
            .into_iter()
            .map(map_decision)
            .collect::<anyhow::Result<Vec<_>>>()?;

        let lesson_sql = format!(
            "SELECT {LESSON_COLUMNS} FROM lessons WHERE project_id = $1 AND status = 'verified' AND (statement ILIKE $2 OR evidence ILIKE $2 OR root_cause ILIKE $2 OR remediation ILIKE $2) ORDER BY updated_at DESC"
        );
        let lessons = sqlx::query(&lesson_sql)
            .bind(project_id)
            .bind(&pattern)
            .fetch_all(&self.pool)
            .await?
            .into_iter()
            .map(map_lesson)
            .collect::<anyhow::Result<Vec<_>>>()?;

        Ok(BrainSearchResult { decisions, lessons })
    }

    #[allow(clippy::too_many_arguments)] // Store boundary mirrors the persisted columns.
    pub async fn create_organization_entry(
        &self,
        organization_id: Uuid,
        project_id: Option<Uuid>,
        kind: String,
        title: String,
        content: String,
        tags: Vec<String>,
        status: Option<String>,
        supersedes_id: Option<Uuid>,
        created_by: Uuid,
    ) -> anyhow::Result<OrganizationBrainEntry> {
        let status = status.unwrap_or_else(|| "draft".into());

        if !ORGANIZATION_ENTRY_KINDS.contains(&kind.as_str()) {
            anyhow::bail!("invalid organization brain entry kind: {kind}");
        }

        if !ORGANIZATION_ENTRY_STATUSES.contains(&status.as_str()) {
            anyhow::bail!("invalid organization brain entry status: {status}");
        }

        if let Some(supersedes_id) = supersedes_id {
            let existing_organization: Option<Uuid> = sqlx::query_scalar(
                "SELECT organization_id FROM organization_brain_entries WHERE id = $1",
            )
            .bind(supersedes_id)
            .fetch_optional(&self.pool)
            .await?;

            if existing_organization != Some(organization_id) {
                anyhow::bail!("superseded entry must belong to the same organization");
            }
        }

        let now = Utc::now();
        let entry = OrganizationBrainEntry {
            id: Uuid::new_v4(),
            organization_id,
            project_id,
            kind,
            title,
            content,
            tags,
            status,
            version: 1,
            supersedes_id,
            created_by: Some(created_by),
            created_at: now,
            updated_at: now,
        };

        let mut transaction = self.pool.begin().await?;

        sqlx::query(
            "INSERT INTO organization_brain_entries (id, organization_id, project_id, kind, title, content, tags, status, version, supersedes_id, created_by, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)",
        )
        .bind(entry.id)
        .bind(entry.organization_id)
        .bind(entry.project_id)
        .bind(&entry.kind)
        .bind(&entry.title)
        .bind(&entry.content)
        .bind(serde_json::to_value(&entry.tags)?)
        .bind(&entry.status)
        .bind(entry.version as i32)
        .bind(entry.supersedes_id)
        .bind(entry.created_by)
        .bind(entry.created_at)
        .bind(entry.updated_at)
        .execute(&mut *transaction)
        .await?;

        sqlx::query(
            "INSERT INTO organization_brain_entry_versions (entry_id, version, title, content, tags, status, created_by, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        )
        .bind(entry.id)
        .bind(entry.version as i32)
        .bind(&entry.title)
        .bind(&entry.content)
        .bind(serde_json::to_value(&entry.tags)?)
        .bind(&entry.status)
        .bind(entry.created_by)
        .bind(entry.created_at)
        .execute(&mut *transaction)
        .await?;

        transaction.commit().await?;

        Ok(entry)
    }

    pub async fn get_organization_entry(
        &self,
        entry_id: Uuid,
    ) -> anyhow::Result<Option<OrganizationBrainEntry>> {
        let sql = format!(
            "SELECT {ORGANIZATION_ENTRY_COLUMNS} FROM organization_brain_entries WHERE id = $1"
        );
        let row = sqlx::query(&sql)
            .bind(entry_id)
            .fetch_optional(&self.pool)
            .await?;

        row.map(map_organization_entry).transpose()
    }

    pub async fn list_organization_entries(
        &self,
        organization_id: Uuid,
        kind: Option<String>,
        status: Option<String>,
        project_id: Option<Uuid>,
    ) -> anyhow::Result<Vec<OrganizationBrainEntry>> {
        let sql = format!(
            "SELECT {ORGANIZATION_ENTRY_COLUMNS} FROM organization_brain_entries WHERE organization_id = $1 AND ($2::text IS NULL OR kind = $2) AND ($3::text IS NULL OR status = $3) AND ($4::uuid IS NULL OR project_id = $4 OR project_id IS NULL) ORDER BY updated_at DESC"
        );
        let rows = sqlx::query(&sql)
            .bind(organization_id)
            .bind(kind)
            .bind(status)
            .bind(project_id)
            .fetch_all(&self.pool)
            .await?;

        rows.into_iter().map(map_organization_entry).collect()
    }

    #[allow(clippy::too_many_arguments)] // Store boundary mirrors the persisted columns.
    pub async fn update_organization_entry(
        &self,
        entry_id: Uuid,
        title: Option<String>,
        content: Option<String>,
        tags: Option<Vec<String>>,
        status: Option<String>,
        supersedes_id: Option<Uuid>,
        updated_by: Uuid,
    ) -> anyhow::Result<Option<OrganizationBrainEntry>> {
        let Some(current) = self.get_organization_entry(entry_id).await? else {
            return Ok(None);
        };

        if let Some(status) = &status {
            if !ORGANIZATION_ENTRY_STATUSES.contains(&status.as_str()) {
                anyhow::bail!("invalid organization brain entry status: {status}");
            }
        }

        if let Some(supersedes_id) = supersedes_id {
            if supersedes_id == entry_id {
                anyhow::bail!("an entry cannot supersede itself");
            }

            let existing_organization: Option<Uuid> = sqlx::query_scalar(
                "SELECT organization_id FROM organization_brain_entries WHERE id = $1",
            )
            .bind(supersedes_id)
            .fetch_optional(&self.pool)
            .await?;

            if existing_organization != Some(current.organization_id) {
                anyhow::bail!("superseded entry must belong to the same organization");
            }
        }

        let next_version = current.version + 1;
        let next_title = title.unwrap_or_else(|| current.title.clone());
        let next_content = content.unwrap_or_else(|| current.content.clone());
        let next_tags = tags.unwrap_or_else(|| current.tags.clone());
        let next_status = status.unwrap_or_else(|| current.status.clone());
        let next_supersedes_id = supersedes_id.or(current.supersedes_id);
        let now = Utc::now();

        let mut transaction = self.pool.begin().await?;

        sqlx::query(
            "UPDATE organization_brain_entries SET title = $1, content = $2, tags = $3, status = $4, version = $5, supersedes_id = $6, updated_at = $7 WHERE id = $8",
        )
        .bind(&next_title)
        .bind(&next_content)
        .bind(serde_json::to_value(&next_tags)?)
        .bind(&next_status)
        .bind(next_version as i32)
        .bind(next_supersedes_id)
        .bind(now)
        .bind(entry_id)
        .execute(&mut *transaction)
        .await?;

        sqlx::query(
            "INSERT INTO organization_brain_entry_versions (entry_id, version, title, content, tags, status, created_by, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        )
        .bind(entry_id)
        .bind(next_version as i32)
        .bind(&next_title)
        .bind(&next_content)
        .bind(serde_json::to_value(&next_tags)?)
        .bind(&next_status)
        .bind(updated_by)
        .bind(now)
        .execute(&mut *transaction)
        .await?;

        transaction.commit().await?;

        self.get_organization_entry(entry_id).await
    }

    pub async fn delete_organization_entry(&self, entry_id: Uuid) -> anyhow::Result<bool> {
        let changed = sqlx::query("DELETE FROM organization_brain_entries WHERE id = $1")
            .bind(entry_id)
            .execute(&self.pool)
            .await?
            .rows_affected();

        Ok(changed > 0)
    }

    pub async fn search_organization_brain(
        &self,
        organization_id: Uuid,
        query: Option<String>,
        kind: Option<String>,
        status: Option<String>,
        project_id: Option<Uuid>,
    ) -> anyhow::Result<OrganizationBrainSearchResult> {
        let pattern = format!("%{}%", query.unwrap_or_default());
        let status = status.unwrap_or_else(|| "active".into());

        let entry_sql = format!(
            "SELECT {ORGANIZATION_ENTRY_COLUMNS} FROM organization_brain_entries WHERE organization_id = $1 AND ($2::text IS NULL OR kind = $2) AND status = $3 AND ($4::uuid IS NULL OR project_id = $4 OR project_id IS NULL) AND (title ILIKE $5 OR content ILIKE $5 OR tags::text ILIKE $5) ORDER BY updated_at DESC"
        );
        let entries = sqlx::query(&entry_sql)
            .bind(organization_id)
            .bind(kind)
            .bind(&status)
            .bind(project_id)
            .bind(&pattern)
            .fetch_all(&self.pool)
            .await?
            .into_iter()
            .map(map_organization_entry)
            .collect::<anyhow::Result<Vec<_>>>()?;

        let decision_sql = format!(
            "SELECT {DECISION_COLUMNS_ALIASED} FROM decisions d JOIN projects p ON p.id = d.project_id WHERE p.organization_id = $1 AND d.status IN ('accepted', 'superseded') AND (d.title ILIKE $2 OR d.context ILIKE $2 OR d.decision ILIKE $2 OR d.consequences ILIKE $2) ORDER BY d.updated_at DESC"
        );
        let decisions = sqlx::query(&decision_sql)
            .bind(organization_id)
            .bind(&pattern)
            .fetch_all(&self.pool)
            .await?
            .into_iter()
            .map(map_decision)
            .collect::<anyhow::Result<Vec<_>>>()?;

        let lesson_sql = format!(
            "SELECT {LESSON_COLUMNS_ALIASED} FROM lessons l JOIN projects p ON p.id = l.project_id WHERE p.organization_id = $1 AND l.status = 'verified' AND (l.statement ILIKE $2 OR l.evidence ILIKE $2 OR l.root_cause ILIKE $2 OR l.remediation ILIKE $2) ORDER BY l.updated_at DESC"
        );
        let lessons = sqlx::query(&lesson_sql)
            .bind(organization_id)
            .bind(&pattern)
            .fetch_all(&self.pool)
            .await?
            .into_iter()
            .map(map_lesson)
            .collect::<anyhow::Result<Vec<_>>>()?;

        Ok(OrganizationBrainSearchResult {
            entries,
            decisions,
            lessons,
        })
    }
}

fn map_decision(row: sqlx::postgres::PgRow) -> anyhow::Result<Decision> {
    Ok(Decision {
        id: row.try_get(0)?,
        project_id: row.try_get(1)?,
        title: row.try_get(2)?,
        status: row.try_get(3)?,
        context: row.try_get(4)?,
        decision: row.try_get(5)?,
        consequences: row.try_get(6)?,
        alternatives: row.try_get(7)?,
        created_by: row.try_get(8)?,
        version: row.try_get::<i32, _>(9)? as u32,
        created_at: row.try_get(10)?,
        updated_at: row.try_get(11)?,
    })
}

fn map_lesson(row: sqlx::postgres::PgRow) -> anyhow::Result<Lesson> {
    Ok(Lesson {
        id: row.try_get(0)?,
        project_id: row.try_get(1)?,
        statement: row.try_get(2)?,
        evidence: row.try_get(3)?,
        root_cause: row.try_get(4)?,
        remediation: row.try_get(5)?,
        regression_test: row.try_get(6)?,
        status: row.try_get(7)?,
        version: row.try_get::<i32, _>(8)? as u32,
        reviewer: row.try_get(9)?,
        created_at: row.try_get(10)?,
        updated_at: row.try_get(11)?,
    })
}

fn map_organization_entry(row: sqlx::postgres::PgRow) -> anyhow::Result<OrganizationBrainEntry> {
    let tags: serde_json::Value = row.try_get(6)?;

    Ok(OrganizationBrainEntry {
        id: row.try_get(0)?,
        organization_id: row.try_get(1)?,
        project_id: row.try_get(2)?,
        kind: row.try_get(3)?,
        title: row.try_get(4)?,
        content: row.try_get(5)?,
        tags: serde_json::from_value(tags)?,
        status: row.try_get(7)?,
        version: row.try_get::<i32, _>(8)? as u32,
        supersedes_id: row.try_get(9)?,
        created_by: row.try_get(10)?,
        created_at: row.try_get(11)?,
        updated_at: row.try_get(12)?,
    })
}
