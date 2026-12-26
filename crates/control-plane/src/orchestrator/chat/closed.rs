//! The fence around a chat that works alone: its copy of the project, the installed tools and the internet. The
//! files and the keys of the owner, this machine's services and the rest of Kepler stay outside.

use std::path::{Path, PathBuf};

use kepler_swarm_engine::fence::{self, ChatFence};

/// Whether a chat can be closed in here. It needs `bwrap`, and the tool server that carries its network.
pub fn fence() -> ChatFence {
    match fence::for_chat() {
        ChatFence::Closed if cfg!(not(unix)) || super::direct::mcp_binary().is_none() => {
            ChatFence::Missing
        }
        found => found,
    }
}

/// The fence of one turn. It closes when it is dropped.
pub struct Closed {
    #[cfg(unix)]
    gate: super::gate::Gate,
    relay: PathBuf,
    settings: PathBuf,
    login: String,
    /// Who signs the commits: the settings that say it are in the home, which is not there.
    signs: Vec<(&'static str, String)>,
}

/// Opens the fence for a turn in `copy`. `None` only where whoever runs the server chose to work without.
#[cfg(unix)]
pub async fn open(copy: &Path) -> Result<Option<Closed>, String> {
    match fence() {
        ChatFence::Open => return Ok(None),
        ChatFence::Missing => {
            return Err("This machine cannot close a chat in, so none works alone here.".into())
        }
        ChatFence::Closed => {}
    }
    crate::agent_copy::unchanged(copy).await?;
    let relay = super::direct::mcp_binary().ok_or("The tool server of Kepler was not found.")?;
    let failed =
        |error: std::io::Error| format!("The fence of the chat could not be made: {error}");
    // Each has to be there to be closed.
    for name in ["hooks", "modules"] {
        std::fs::create_dir_all(copy.join(".git").join(name)).map_err(failed)?;
    }
    let settings = settings_of(copy).ok_or("HOME is not set, so the chat has no settings.")?;
    std::fs::create_dir_all(&settings).map_err(failed)?;
    let kepler = super::direct::local_api_url();
    let kepler = kepler.trim_start_matches("http://").to_string();
    Ok(Some(Closed {
        gate: super::gate::Gate::open(kepler).map_err(failed)?,
        relay,
        settings,
        login: login::token().await?,
        signs: signs(copy).await,
    }))
}

#[cfg(not(unix))]
pub async fn open(_copy: &Path) -> Result<Option<Closed>, String> {
    match fence() {
        ChatFence::Open => Ok(None),
        _ => Err("This machine cannot close a chat in, so none works alone here.".into()),
    }
}

#[cfg(unix)]
async fn signs(copy: &Path) -> Vec<(&'static str, String)> {
    let mut all = Vec::new();
    for (key, names) in [
        ("user.name", ["GIT_AUTHOR_NAME", "GIT_COMMITTER_NAME"]),
        ("user.email", ["GIT_AUTHOR_EMAIL", "GIT_COMMITTER_EMAIL"]),
    ] {
        let found = crate::workspace::git_output(copy, &["config", key], 10).await;
        let value = found.unwrap_or_default().trim().to_string();
        if !value.is_empty() {
            all.extend(names.map(|name| (name, value.clone())));
        }
    }
    all
}

/// One folder for each copy: the sessions of the chat, and none of whoever runs this server.
fn settings_of(copy: &Path) -> Option<PathBuf> {
    use sha2::{Digest, Sha256};
    let state = std::env::var_os("XDG_STATE_HOME")
        .map(PathBuf::from)
        .or_else(|| Some(PathBuf::from(std::env::var_os("HOME")?).join(".local/state")))?;
    let digest = Sha256::digest(copy.as_os_str().as_encoded_bytes());
    let name: String = digest[..8]
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    Some(state.join("kepler/chat").join(name))
}

impl Closed {
    /// What goes before the arguments of the CLI: the fence, then the way out, then the program.
    #[cfg(unix)]
    pub fn around(&self, program: &Path, copy: &Path, reads: &[&Path]) -> Vec<String> {
        // A link in the home points to nothing inside.
        let program = std::fs::canonicalize(program).unwrap_or_else(|_| program.to_path_buf());
        let relay = std::fs::canonicalize(&self.relay).unwrap_or_else(|_| self.relay.clone());
        let mut seen: Vec<PathBuf> = reads.iter().map(|path| path.to_path_buf()).collect();
        seen.extend([program.clone(), relay.clone()]);
        if self.relay != relay {
            // The settings of the tools name it as it was found.
            seen.push(self.relay.clone());
        }
        let mut args = fence::around_chat(&fence::ChatRoom {
            copy,
            settings: &self.settings,
            turn: self.gate.folder(),
            reads: &seen,
        });
        args.extend([
            "--".to_string(),
            relay.to_string_lossy().into_owned(),
            "--fenced".to_string(),
            format!("{}/net.sock", fence::TURN),
            program.to_string_lossy().into_owned(),
        ]);
        args
    }

    #[cfg(not(unix))]
    pub fn around(&self, _program: &Path, _copy: &Path, _reads: &[&Path]) -> Vec<String> {
        Vec::new()
    }

    pub fn environment(&self) -> Vec<(&'static str, String)> {
        let proxy = "http://127.0.0.1:3128".to_string();
        let mut all = vec![
            ("CLAUDE_CONFIG_DIR", self.settings.display().to_string()),
            ("CLAUDE_CODE_SHELL", format!("{}/bash", fence::TURN)),
            ("CLAUDE_CODE_OAUTH_TOKEN", self.login.clone()),
            ("CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "1".to_string()),
        ];
        for name in ["HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy"] {
            all.push((name, proxy.clone()));
        }
        all.extend(self.signs.iter().cloned());
        for name in ["NO_PROXY", "no_proxy"] {
            all.push((name, String::new()));
        }
        all
    }
}

/// The login the CLI already has on this machine. Inside goes only the part that ends by itself within hours:
/// with the other part somebody could make new ones.
#[cfg(unix)]
mod login {
    use std::path::PathBuf;
    use std::process::Stdio;
    use std::time::Duration;

    use serde_json::Value;

    /// The CLI makes a new one in the last minutes of the old.
    const LEFT: i64 = 5 * 60;

    pub async fn token() -> Result<String, String> {
        if let Some(token) = std::env::var("CLAUDE_CODE_OAUTH_TOKEN")
            .ok()
            .filter(|t| !t.is_empty())
        {
            return Ok(token);
        }
        let read = || {
            let text = std::fs::read_to_string(file()?).ok()?;
            current(&text, chrono::Utc::now().timestamp())
        };
        if let Some(token) = read() {
            return Ok(token);
        }
        // Outside the fence, without tools and with nothing of anybody's in it.
        renew().await;
        read().ok_or_else(|| {
            "Claude Code is not signed in on this machine. Open it once in a terminal and sign in.".into()
        })
    }

    fn file() -> Option<PathBuf> {
        let folder = std::env::var_os("CLAUDE_CONFIG_DIR").map(PathBuf::from);
        let folder =
            folder.or_else(|| Some(PathBuf::from(std::env::var_os("HOME")?).join(".claude")))?;
        Some(folder.join(".credentials.json"))
    }

    pub(super) fn current(text: &str, now: i64) -> Option<String> {
        let all: Value = serde_json::from_str(text).ok()?;
        let login = &all["claudeAiOauth"];
        let ends = login["expiresAt"].as_i64()? / 1000;
        let token = login["accessToken"]
            .as_str()
            .filter(|token| !token.is_empty())?;
        (ends - now > LEFT).then(|| token.to_string())
    }

    async fn renew() {
        let Some(program) = super::super::claude::binary() else {
            return;
        };
        let run = tokio::process::Command::new(program)
            .args(["-p", "--model", "haiku", "--tools", "", "--safe-mode"])
            .args(["--strict-mcp-config", "--no-session-persistence", "Say ok."])
            .current_dir(std::env::temp_dir())
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .status();
        let _ = tokio::time::timeout(Duration::from_secs(40), run).await;
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn only_the_part_of_the_login_that_ends_is_taken() {
        let text = r#"{"claudeAiOauth": {"accessToken": "short", "refreshToken": "long", "expiresAt": 10000000}}"#;
        assert_eq!(login::current(text, 0).as_deref(), Some("short"));
        assert_eq!(
            login::current(text, 9_800),
            None,
            "it ends during the answer"
        );
        assert_eq!(login::current("{}", 0), None);
    }

    #[tokio::test]
    async fn the_commits_are_signed_by_the_owner_of_the_project() {
        let copy = std::env::temp_dir().join(format!("kepler-signs-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&copy).expect("folder");
        for args in [
            vec!["init", "-q"],
            vec!["config", "user.name", "Ada"],
            vec!["config", "user.email", "ada@example.invalid"],
        ] {
            let git = std::process::Command::new("git")
                .arg("-C")
                .arg(&copy)
                .args(args)
                .status();
            assert!(git.expect("git").success());
        }
        let found = signs(&copy).await;
        assert!(
            found.contains(&("GIT_AUTHOR_NAME", "Ada".to_string())),
            "{found:?}"
        );
        assert!(found.contains(&("GIT_COMMITTER_EMAIL", "ada@example.invalid".to_string())));
        std::fs::remove_dir_all(&copy).expect("clean");
    }

    #[test]
    fn each_copy_has_settings_of_its_own() {
        let one = settings_of(Path::new("/copies/a/claude-code"));
        assert_ne!(one, settings_of(Path::new("/copies/b/claude-code")));
        assert!(one.is_some_and(|path| path.to_string_lossy().contains("kepler/chat")));
    }
}
