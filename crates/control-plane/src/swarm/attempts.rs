//! Task attempts: one row per try at a task, with a lease that keeps two workers from running the
//! same task at once. The lease is written here; the process supervisor stays in the swarm engine.
//!
//! `status`: `running` while the worker holds the lease, then `done` or `failed` with the exit code.
//! `expired` is the state a sweeper writes when a lease runs out without a heartbeat.

use chrono::{DateTime, Duration, Utc};
use sqlx::{PgPool, Row};
use uuid::Uuid;

const COLUMNS: &str = "id, task_id, attempt, worker, status, lease_expires_at, heartbeat_at, exit_code, created_at, updated_at";

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, utoipa::ToSchema)]
pub struct TaskAttempt {
    pub id: Uuid,
    pub task_id: Uuid,
    pub attempt: i32,
    pub worker: Option<String>,
    pub status: String,
    pub lease_expires_at: Option<DateTime<Utc>>,
    pub heartbeat_at: Option<DateTime<Utc>>,
    pub exit_code: Option<i32>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// The attempt number after the ones already recorded: max + 1, starting at 1.
pub fn next_attempt(recorded: &[i32]) -> i32 {
    recorded
        .iter()
        .copied()
        .max()
        .unwrap_or(0)
        .saturating_add(1)
}

/// When a lease acquired at `now` runs out. A zero or negative request still grants one second, so
/// a typo cannot write a lease that is already expired.
pub fn lease_from(now: DateTime<Utc>, lease_secs: i64) -> DateTime<Utc> {
    now + Duration::seconds(lease_secs.max(1))
}

/// Starts the next attempt for a task and holds a lease for `lease_secs`. Returns `None` only if
/// another attempt already holds an unexpired lease, so a caller can wait instead of running twice.
pub async fn start_attempt(
    pool: &PgPool,
    task_id: Uuid,
    worker: Option<&str>,
    lease_secs: i64,
) -> anyhow::Result<Option<TaskAttempt>> {
    let now = Utc::now();
    let lease_expires_at = lease_from(now, lease_secs);

    let mut tx = pool.begin().await?;

    // A live lease on the same task means somebody is already working it.
    let busy: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM task_attempts WHERE task_id = $1 AND status = 'running' AND lease_expires_at > $2)",
    )
    .bind(task_id)
    .bind(now)
    .fetch_one(&mut *tx)
    .await?;
    if busy {
        tx.rollback().await?;
        return Ok(None);
    }

    let recorded: Vec<i32> =
        sqlx::query_scalar("SELECT attempt FROM task_attempts WHERE task_id = $1")
            .bind(task_id)
            .fetch_all(&mut *tx)
            .await?;
    let attempt = next_attempt(&recorded);

    let id = Uuid::new_v4();
    let sql = format!("INSERT INTO task_attempts (id, task_id, attempt, worker, status, lease_expires_at, heartbeat_at, created_at, updated_at) VALUES ($1, $2, $3, $4, 'running', $5, $6, $6, $6) RETURNING {COLUMNS}");
    let row = sqlx::query(&sql)
        .bind(id)
        .bind(task_id)
        .bind(attempt)
        .bind(worker)
        .bind(lease_expires_at)
        .bind(now)
        .fetch_one(&mut *tx)
        .await?;

    tx.commit().await?;
    map_attempt(row).map(Some)
}

/// Extends a running attempt's lease. A finished attempt is left alone.
pub async fn heartbeat(pool: &PgPool, attempt_id: Uuid, lease_secs: i64) -> anyhow::Result<bool> {
    let now = Utc::now();
    let lease_expires_at = lease_from(now, lease_secs);
    let changed = sqlx::query(
        "UPDATE task_attempts SET heartbeat_at = $2, lease_expires_at = $3, updated_at = $2 \
         WHERE id = $1 AND status = 'running'",
    )
    .bind(attempt_id)
    .bind(now)
    .bind(lease_expires_at)
    .execute(pool)
    .await?
    .rows_affected();

    Ok(changed > 0)
}

/// Closes an attempt with its outcome. The lease is released so a later attempt can start.
pub async fn finish(
    pool: &PgPool,
    attempt_id: Uuid,
    status: &str,
    exit_code: Option<i32>,
) -> anyhow::Result<bool> {
    let changed = sqlx::query(
        "UPDATE task_attempts SET status = $2, exit_code = $3, lease_expires_at = NULL, updated_at = $4 \
         WHERE id = $1",
    )
    .bind(attempt_id)
    .bind(status)
    .bind(exit_code)
    .bind(Utc::now())
    .execute(pool)
    .await?
    .rows_affected();

    Ok(changed > 0)
}

/// Every running attempt whose lease ran out: what a sweeper turns into `expired`.
pub async fn expired(pool: &PgPool) -> anyhow::Result<Vec<TaskAttempt>> {
    let sql = format!(
        "SELECT {COLUMNS} FROM task_attempts WHERE status = 'running' AND lease_expires_at IS NOT NULL AND lease_expires_at < $1 ORDER BY lease_expires_at ASC"
    );
    let rows = sqlx::query(&sql).bind(Utc::now()).fetch_all(pool).await?;

    rows.into_iter().map(map_attempt).collect()
}

fn map_attempt(row: sqlx::postgres::PgRow) -> anyhow::Result<TaskAttempt> {
    Ok(TaskAttempt {
        id: row.try_get(0)?,
        task_id: row.try_get(1)?,
        attempt: row.try_get(2)?,
        worker: row.try_get(3)?,
        status: row.try_get(4)?,
        lease_expires_at: row.try_get(5)?,
        heartbeat_at: row.try_get(6)?,
        exit_code: row.try_get(7)?,
        created_at: row.try_get(8)?,
        updated_at: row.try_get(9)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_first_attempt_is_one_and_the_numbers_never_repeat() {
        assert_eq!(next_attempt(&[]), 1);
        assert_eq!(next_attempt(&[1]), 2);
        assert_eq!(next_attempt(&[3, 1]), 4, "max + 1, not count + 1");
        assert_eq!(next_attempt(&[1, 2]), 3);
    }

    #[test]
    fn a_lease_is_a_duration_from_now_and_never_already_expired() {
        let now = Utc::now();
        let lease = lease_from(now, 900);
        assert_eq!((lease - now).num_seconds(), 900);
        assert!(
            lease_from(now, 0) > now,
            "zero secs still grants one second"
        );
        assert!(
            lease_from(now, -30) > now,
            "a negative lease cannot expire at birth"
        );
    }
}
