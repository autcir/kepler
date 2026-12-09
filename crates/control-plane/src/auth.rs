use argon2::{password_hash::SaltString, Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use chrono::{DateTime, Duration, Utc};
use rand::RngCore;
use serde::Serialize;
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use utoipa::ToSchema;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, ToSchema, sqlx::FromRow)]
pub struct User {
    pub id: Uuid,
    pub email: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, ToSchema, sqlx::FromRow)]
pub struct Organization {
    pub id: Uuid,
    pub name: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone)]
pub struct AuthContext {
    pub user: User,
    pub organization: Organization,
    pub role: Role,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum Role {
    Owner,
    Admin,
    Member,
    Viewer,
}

impl Role {
    pub fn as_str(&self) -> &'static str {
        match self {
            Role::Owner => "owner",
            Role::Admin => "admin",
            Role::Member => "member",
            Role::Viewer => "viewer",
        }
    }

    pub fn can_create_project(&self) -> bool {
        matches!(self, Role::Owner | Role::Admin | Role::Member)
    }

    pub fn can_manage_members(&self) -> bool {
        matches!(self, Role::Owner | Role::Admin)
    }
}

#[derive(Debug, sqlx::FromRow)]
struct AuthContextRow {
    user_id: Uuid,
    email: String,
    user_created_at: DateTime<Utc>,
    organization_id: Uuid,
    organization_name: String,
    organization_created_at: DateTime<Utc>,
    role: String,
}

#[derive(Clone)]
pub struct AuthStore {
    pool: PgPool,
}

impl AuthStore {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    pub async fn register(
        &self,
        email: &str,
        password: &str,
    ) -> anyhow::Result<(User, Organization)> {
        let email = email.trim().to_lowercase();

        if email.is_empty() || !email.contains('@') {
            anyhow::bail!("invalid email");
        }

        if password.len() < 8 {
            anyhow::bail!("password must be at least 8 characters");
        }

        let existing = sqlx::query_scalar::<_, Uuid>("SELECT id FROM users WHERE email = $1")
            .bind(&email)
            .fetch_optional(&self.pool)
            .await?;

        if existing.is_some() {
            anyhow::bail!("email already registered");
        }

        let password_hash = hash_password(password)?;
        let mut transaction = self.pool.begin().await?;

        let user = sqlx::query_as::<_, User>(
            "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, created_at",
        )
        .bind(&email)
        .bind(&password_hash)
        .fetch_one(&mut *transaction)
        .await?;

        let organization = sqlx::query_as::<_, Organization>(
            "INSERT INTO organizations (name) VALUES ($1) RETURNING id, name, created_at",
        )
        .bind(format!("{} organization", email))
        .fetch_one(&mut *transaction)
        .await?;

        sqlx::query(
            "INSERT INTO memberships (organization_id, user_id, role) VALUES ($1, $2, 'owner')",
        )
        .bind(organization.id)
        .bind(user.id)
        .execute(&mut *transaction)
        .await?;

        transaction.commit().await?;

        Ok((user, organization))
    }

    pub async fn login(&self, email: &str, password: &str) -> anyhow::Result<String> {
        let email = email.trim().to_lowercase();

        let user =
            sqlx::query_as::<_, User>("SELECT id, email, created_at FROM users WHERE email = $1")
                .bind(&email)
                .fetch_optional(&self.pool)
                .await?;

        let user = user.ok_or_else(|| anyhow::anyhow!("invalid credentials"))?;

        let password_hash =
            sqlx::query_scalar::<_, String>("SELECT password_hash FROM users WHERE id = $1")
                .bind(user.id)
                .fetch_one(&self.pool)
                .await?;

        if !verify_password(password, &password_hash)? {
            anyhow::bail!("invalid credentials");
        }

        let token = generate_token();
        let token_hash = hash_token(&token);
        let expires_at = Utc::now() + Duration::days(7);

        sqlx::query("INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)")
            .bind(user.id)
            .bind(&token_hash)
            .bind(expires_at)
            .execute(&self.pool)
            .await?;

        Ok(token)
    }

    pub async fn authenticate(&self, token: &str) -> anyhow::Result<Option<AuthContext>> {
        let token_hash = hash_token(token);

        let row = sqlx::query_as::<_, AuthContextRow>(
            r#"
            SELECT
                u.id AS user_id,
                u.email,
                u.created_at AS user_created_at,
                o.id AS organization_id,
                o.name AS organization_name,
                o.created_at AS organization_created_at,
                m.role
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            JOIN memberships m ON m.user_id = u.id
            JOIN organizations o ON o.id = m.organization_id
            WHERE s.token_hash = $1 AND s.expires_at > now()
            ORDER BY m.created_at
            LIMIT 1
            "#,
        )
        .bind(&token_hash)
        .fetch_optional(&self.pool)
        .await?;

        let row = match row {
            Some(row) => row,
            None => return Ok(None),
        };

        let role = match row.role.as_str() {
            "owner" => Role::Owner,
            "admin" => Role::Admin,
            "member" => Role::Member,
            "viewer" => Role::Viewer,
            _ => anyhow::bail!("unknown role"),
        };

        Ok(Some(AuthContext {
            user: User {
                id: row.user_id,
                email: row.email,
                created_at: row.user_created_at,
            },
            organization: Organization {
                id: row.organization_id,
                name: row.organization_name,
                created_at: row.organization_created_at,
            },
            role,
        }))
    }

    pub async fn logout(&self, token: &str) -> anyhow::Result<bool> {
        let token_hash = hash_token(token);

        let result = sqlx::query("DELETE FROM sessions WHERE token_hash = $1")
            .bind(&token_hash)
            .execute(&self.pool)
            .await?;

        Ok(result.rows_affected() > 0)
    }

    pub async fn issue_desktop_session(&self) -> anyhow::Result<(AuthContext, String)> {
        let email = "local-owner@kepler.local";
        let existing: Option<Uuid> = sqlx::query_scalar("SELECT id FROM users WHERE email = $1")
            .bind(email)
            .fetch_optional(&self.pool)
            .await?;

        let user_id = match existing {
            Some(id) => id,
            None => {
                let random_pw = generate_token();
                let (user, _) = self.register(email, &random_pw).await?;
                user.id
            }
        };

        let token = generate_token();
        let token_hash = hash_token(&token);
        let session_id = Uuid::new_v4();
        let now = Utc::now();
        let expires_at = now + Duration::days(7);

        sqlx::query(
            "INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES ($1, $2, $3, $4, $5)",
        )
        .bind(session_id)
        .bind(user_id)
        .bind(&token_hash)
        .bind(expires_at)
        .bind(now)
        .execute(&self.pool)
        .await?;

        let context = self
            .authenticate(&token)
            .await?
            .ok_or_else(|| anyhow::anyhow!("failed to resolve desktop session"))?;

        Ok((context, token))
    }
}

fn hash_password(password: &str) -> anyhow::Result<String> {
    let salt = SaltString::generate(&mut rand::rngs::OsRng);
    let argon2 = Argon2::default();

    Ok(argon2
        .hash_password(password.as_bytes(), &salt)?
        .to_string())
}

fn verify_password(password: &str, password_hash: &str) -> anyhow::Result<bool> {
    let parsed = PasswordHash::new(password_hash)?;

    Ok(Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok())
}

fn generate_token() -> String {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);

    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn hash_token(token: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(token.as_bytes());

    format!("{:x}", hasher.finalize())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_hash_is_deterministic() {
        let token = "test-token";
        assert_eq!(hash_token(token), hash_token(token));
    }

    #[test]
    fn viewer_cannot_create_project() {
        assert!(!Role::Viewer.can_create_project());
    }

    #[test]
    fn member_can_create_project() {
        assert!(Role::Member.can_create_project());
    }

    #[test]
    fn admin_can_manage_members() {
        assert!(Role::Admin.can_manage_members());
    }

    #[test]
    fn viewer_cannot_manage_members() {
        assert!(!Role::Viewer.can_manage_members());
    }

    #[test]
    fn password_hash_and_verify_roundtrip() {
        let hash = hash_password("correct-password").unwrap();
        assert!(verify_password("correct-password", &hash).unwrap());
        assert!(!verify_password("wrong-password", &hash).unwrap());
    }
}
