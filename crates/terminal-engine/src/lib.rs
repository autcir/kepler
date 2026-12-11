//! Kepler Terminal Engine (M1).
//!
//! Provides PTY and pipe terminal sessions with ring-buffered output,
//! live broadcast streaming, resizing, input delivery, and lifecycle control.
//! Adapted from architectural patterns in `herdr` (Apache-2.0).

use std::collections::{BTreeMap, HashMap, VecDeque};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::process::Stdio;
use std::sync::{Arc, Mutex as StdMutex};

use chrono::{DateTime, Utc};
use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize};
use serde::{Deserialize, Serialize};
use thiserror::Error;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::process::Command;
use tokio::sync::{broadcast, Mutex, RwLock};
use uuid::Uuid;

const DEFAULT_RING_CAPACITY: usize = 1024 * 1024; // 1 MiB
const BROADCAST_CAPACITY: usize = 256;

#[derive(Debug, Error)]
pub enum TerminalError {
    #[error("session not found: {0}")]
    SessionNotFound(Uuid),
    #[error("program cannot be empty")]
    EmptyProgram,
    #[error("invalid working directory: {0}")]
    InvalidWorkingDirectory(String),
    #[error("failed to spawn process: {0}")]
    SpawnFailed(String),
    #[error("failed to write to terminal: {0}")]
    WriteFailed(String),
    #[error("failed to resize terminal: {0}")]
    ResizeFailed(String),
    #[error("terminal session is not running")]
    NotRunning,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TerminalMode {
    Pty { rows: u16, cols: u16 },
    Pipe,
}

impl Default for TerminalMode {
    fn default() -> Self {
        Self::Pty {
            rows: 32,
            cols: 120,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SessionState {
    Running,
    Exited,
    Terminated,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TerminalSpawnConfig {
    pub program: String,
    pub args: Vec<String>,
    pub working_directory: Option<PathBuf>,
    pub env: BTreeMap<String, String>,
    pub inherit_env: bool,
    pub mode: TerminalMode,
    /// Leave stdin closed after spawn. Non-interactive CLIs read stdin until EOF before they start.
    #[serde(default)]
    pub close_stdin: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TerminalOutputChunk {
    pub session_id: Uuid,
    pub stream: OutputStream,
    pub data: String,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum OutputStream {
    Pty,
    Stdout,
    Stderr,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TerminalSnapshot {
    pub id: Uuid,
    pub program: String,
    pub args: Vec<String>,
    pub working_directory: Option<PathBuf>,
    pub mode: TerminalMode,
    pub state: SessionState,
    pub pid: Option<u32>,
    pub exit_code: Option<i32>,
    pub created_at: DateTime<Utc>,
    pub ended_at: Option<DateTime<Utc>>,
}

struct OutputRingBuffer {
    bytes: VecDeque<u8>,
    capacity: usize,
}

impl OutputRingBuffer {
    fn new(capacity: usize) -> Self {
        Self {
            bytes: VecDeque::with_capacity(capacity.min(64 * 1024)),
            capacity,
        }
    }

    fn push(&mut self, data: &[u8]) {
        if data.len() >= self.capacity {
            self.bytes.clear();
            let start = data.len() - self.capacity;
            self.bytes.extend(&data[start..]);
            return;
        }
        let overflow = (self.bytes.len() + data.len()).saturating_sub(self.capacity);
        if overflow > 0 {
            self.bytes.drain(..overflow);
        }
        self.bytes.extend(data);
    }

    fn read_lossy(&self) -> String {
        let slice: Vec<u8> = self.bytes.iter().copied().collect();
        String::from_utf8_lossy(&slice).into_owned()
    }
}

enum SessionControl {
    Pty {
        master: StdMutex<Box<dyn MasterPty + Send>>,
        writer: StdMutex<Box<dyn Write + Send>>,
        killer: StdMutex<Option<Box<dyn portable_pty::ChildKiller + Send + Sync>>>,
    },
    Pipe {
        stdin: Mutex<Option<tokio::process::ChildStdin>>,
        kill_tx: StdMutex<Option<tokio::sync::oneshot::Sender<()>>>,
    },
}

struct SessionInner {
    id: Uuid,
    config: TerminalSpawnConfig,
    pid: Option<u32>,
    state: RwLock<SessionState>,
    exit_code: RwLock<Option<i32>>,
    created_at: DateTime<Utc>,
    ended_at: RwLock<Option<DateTime<Utc>>>,
    ring: StdMutex<OutputRingBuffer>,
    output_tx: broadcast::Sender<TerminalOutputChunk>,
    control: SessionControl,
}

#[derive(Clone)]
pub struct TerminalSession {
    inner: Arc<SessionInner>,
}

impl TerminalSession {
    pub fn id(&self) -> Uuid {
        self.inner.id
    }

    pub fn pid(&self) -> Option<u32> {
        self.inner.pid
    }

    pub fn subscribe(&self) -> broadcast::Receiver<TerminalOutputChunk> {
        self.inner.output_tx.subscribe()
    }

    pub fn read_history(&self) -> String {
        self.inner
            .ring
            .lock()
            .map(|guard| guard.read_lossy())
            .unwrap_or_default()
    }

    pub async fn snapshot(&self) -> TerminalSnapshot {
        let state = *self.inner.state.read().await;
        let exit_code = *self.inner.exit_code.read().await;
        let ended_at = *self.inner.ended_at.read().await;
        TerminalSnapshot {
            id: self.inner.id,
            program: self.inner.config.program.clone(),
            args: self.inner.config.args.clone(),
            working_directory: self.inner.config.working_directory.clone(),
            mode: self.inner.config.mode,
            state,
            pid: self.inner.pid,
            exit_code,
            created_at: self.inner.created_at,
            ended_at,
        }
    }

    pub async fn write_input(&self, data: &[u8]) -> Result<(), TerminalError> {
        if *self.inner.state.read().await != SessionState::Running {
            return Err(TerminalError::NotRunning);
        }

        match &self.inner.control {
            SessionControl::Pty { writer, .. } => {
                let mut guard = writer
                    .lock()
                    .map_err(|err| TerminalError::WriteFailed(err.to_string()))?;
                guard
                    .write_all(data)
                    .and_then(|_| guard.flush())
                    .map_err(|err| TerminalError::WriteFailed(err.to_string()))
            }
            SessionControl::Pipe { stdin, .. } => {
                let mut guard = stdin.lock().await;
                let Some(stdin_handle) = guard.as_mut() else {
                    return Err(TerminalError::NotRunning);
                };
                stdin_handle
                    .write_all(data)
                    .await
                    .map_err(|err| TerminalError::WriteFailed(err.to_string()))?;
                stdin_handle
                    .flush()
                    .await
                    .map_err(|err| TerminalError::WriteFailed(err.to_string()))
            }
        }
    }

    pub async fn resize(&self, rows: u16, cols: u16) -> Result<(), TerminalError> {
        match &self.inner.control {
            SessionControl::Pty { master, .. } => {
                let guard = master
                    .lock()
                    .map_err(|err| TerminalError::ResizeFailed(err.to_string()))?;
                guard
                    .resize(PtySize {
                        rows,
                        cols,
                        pixel_width: 0,
                        pixel_height: 0,
                    })
                    .map_err(|err| TerminalError::ResizeFailed(err.to_string()))
            }
            SessionControl::Pipe { .. } => Ok(()),
        }
    }

    pub async fn interrupt(&self) -> Result<(), TerminalError> {
        if *self.inner.state.read().await != SessionState::Running {
            return Err(TerminalError::NotRunning);
        }
        match &self.inner.control {
            SessionControl::Pty { .. } => self.write_input(&[0x03]).await,
            SessionControl::Pipe { .. } => self.terminate().await,
        }
    }

    pub async fn terminate(&self) -> Result<(), TerminalError> {
        match &self.inner.control {
            SessionControl::Pty { killer, .. } => {
                let mut guard = killer
                    .lock()
                    .map_err(|err| TerminalError::WriteFailed(err.to_string()))?;
                if let Some(mut handle) = guard.take() {
                    let _ = handle.kill();
                }
            }
            SessionControl::Pipe { kill_tx, .. } => {
                if let Ok(mut guard) = kill_tx.lock() {
                    if let Some(tx) = guard.take() {
                        let _ = tx.send(());
                    }
                }
            }
        }
        *self.inner.state.write().await = SessionState::Terminated;
        let mut ended = self.inner.ended_at.write().await;
        if ended.is_none() {
            *ended = Some(Utc::now());
        }
        Ok(())
    }

    fn record_output(&self, stream: OutputStream, bytes: &[u8]) {
        if bytes.is_empty() {
            return;
        }
        if let Ok(mut ring) = self.inner.ring.lock() {
            ring.push(bytes);
        }
        let chunk = TerminalOutputChunk {
            session_id: self.inner.id,
            stream,
            data: String::from_utf8_lossy(bytes).into_owned(),
            timestamp: Utc::now(),
        };
        let _ = self.inner.output_tx.send(chunk);
    }
}

#[derive(Clone, Default)]
pub struct TerminalManager {
    sessions: Arc<RwLock<HashMap<Uuid, TerminalSession>>>,
}

impl TerminalManager {
    pub fn new() -> Self {
        Self::default()
    }

    pub async fn spawn(
        &self,
        config: TerminalSpawnConfig,
    ) -> Result<TerminalSession, TerminalError> {
        if config.program.trim().is_empty() {
            return Err(TerminalError::EmptyProgram);
        }
        if let Some(dir) = &config.working_directory {
            if !dir.exists() || !dir.is_dir() {
                return Err(TerminalError::InvalidWorkingDirectory(
                    dir.display().to_string(),
                ));
            }
        }

        let session = match config.mode {
            TerminalMode::Pty { rows, cols } => spawn_pty_session(config, rows, cols)?,
            TerminalMode::Pipe => spawn_pipe_session(config).await?,
        };

        self.sessions
            .write()
            .await
            .insert(session.id(), session.clone());

        Ok(session)
    }

    pub async fn get(&self, id: Uuid) -> Result<TerminalSession, TerminalError> {
        self.sessions
            .read()
            .await
            .get(&id)
            .cloned()
            .ok_or(TerminalError::SessionNotFound(id))
    }

    pub async fn list(&self) -> Vec<TerminalSnapshot> {
        let sessions: Vec<TerminalSession> = self.sessions.read().await.values().cloned().collect();
        let mut snapshots = Vec::with_capacity(sessions.len());
        for session in sessions {
            snapshots.push(session.snapshot().await);
        }
        snapshots
    }

    pub async fn remove(&self, id: Uuid) -> Result<(), TerminalError> {
        let session = self
            .sessions
            .write()
            .await
            .remove(&id)
            .ok_or(TerminalError::SessionNotFound(id))?;
        let _ = session.terminate().await;
        Ok(())
    }
}

fn spawn_pty_session(
    config: TerminalSpawnConfig,
    rows: u16,
    cols: u16,
) -> Result<TerminalSession, TerminalError> {
    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|err| TerminalError::SpawnFailed(err.to_string()))?;

    let mut cmd = CommandBuilder::new(&config.program);
    cmd.args(&config.args);
    if !config.inherit_env {
        cmd.env_clear();
    }
    for (key, value) in &config.env {
        cmd.env(key, value);
    }
    if let Some(dir) = &config.working_directory {
        cmd.cwd(dir);
    }

    let mut child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|err| TerminalError::SpawnFailed(err.to_string()))?;
    drop(pair.slave);

    let pid = child.process_id();
    let killer = child.clone_killer();
    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|err| TerminalError::SpawnFailed(err.to_string()))?;
    let writer = pair
        .master
        .take_writer()
        .map_err(|err| TerminalError::SpawnFailed(err.to_string()))?;

    let (output_tx, _) = broadcast::channel(BROADCAST_CAPACITY);
    let session = TerminalSession {
        inner: Arc::new(SessionInner {
            id: Uuid::new_v4(),
            config,
            pid,
            state: RwLock::new(SessionState::Running),
            exit_code: RwLock::new(None),
            created_at: Utc::now(),
            ended_at: RwLock::new(None),
            ring: StdMutex::new(OutputRingBuffer::new(DEFAULT_RING_CAPACITY)),
            output_tx,
            control: SessionControl::Pty {
                master: StdMutex::new(pair.master),
                writer: StdMutex::new(writer),
                killer: StdMutex::new(Some(killer)),
            },
        }),
    };

    let reader_session = session.clone();
    tokio::task::spawn_blocking(move || {
        let mut buf = [0u8; 4096];
        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => reader_session.record_output(OutputStream::Pty, &buf[..n]),
                Err(_) => break,
            }
        }
    });

    let wait_session = session.clone();
    tokio::task::spawn_blocking(move || {
        let code = match child.wait() {
            Ok(status) => Some(status.exit_code() as i32),
            Err(_) => None,
        };
        let rt = tokio::runtime::Handle::current();
        rt.block_on(async move {
            *wait_session.inner.exit_code.write().await = code;
            let mut state = wait_session.inner.state.write().await;
            if *state == SessionState::Running {
                *state = SessionState::Exited;
            }
            let mut ended = wait_session.inner.ended_at.write().await;
            if ended.is_none() {
                *ended = Some(Utc::now());
            }
        });
    });

    Ok(session)
}

async fn spawn_pipe_session(config: TerminalSpawnConfig) -> Result<TerminalSession, TerminalError> {
    let mut cmd = Command::new(&config.program);
    cmd.args(&config.args)
        .stdin(if config.close_stdin {
            Stdio::null()
        } else {
            Stdio::piped()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    if !config.inherit_env {
        cmd.env_clear();
    }
    for (key, value) in &config.env {
        cmd.env(key, value);
    }
    if let Some(dir) = &config.working_directory {
        cmd.current_dir(dir);
    }

    let mut child = cmd
        .spawn()
        .map_err(|err| TerminalError::SpawnFailed(err.to_string()))?;

    let pid = child.id();
    let stdin = child.stdin.take();
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    let (kill_tx, mut kill_rx) = tokio::sync::oneshot::channel();
    let (output_tx, _) = broadcast::channel(BROADCAST_CAPACITY);

    let session = TerminalSession {
        inner: Arc::new(SessionInner {
            id: Uuid::new_v4(),
            config,
            pid,
            state: RwLock::new(SessionState::Running),
            exit_code: RwLock::new(None),
            created_at: Utc::now(),
            ended_at: RwLock::new(None),
            ring: StdMutex::new(OutputRingBuffer::new(DEFAULT_RING_CAPACITY)),
            output_tx,
            control: SessionControl::Pipe {
                stdin: Mutex::new(stdin),
                kill_tx: StdMutex::new(Some(kill_tx)),
            },
        }),
    };

    if let Some(mut out) = stdout {
        let s = session.clone();
        tokio::spawn(async move {
            let mut buf = [0u8; 4096];
            loop {
                match out.read(&mut buf).await {
                    Ok(0) | Err(_) => break,
                    Ok(n) => s.record_output(OutputStream::Stdout, &buf[..n]),
                }
            }
        });
    }

    if let Some(mut err_stream) = stderr {
        let s = session.clone();
        tokio::spawn(async move {
            let mut buf = [0u8; 4096];
            loop {
                match err_stream.read(&mut buf).await {
                    Ok(0) | Err(_) => break,
                    Ok(n) => s.record_output(OutputStream::Stderr, &buf[..n]),
                }
            }
        });
    }

    let wait_session = session.clone();
    tokio::spawn(async move {
        let exit_code = tokio::select! {
            status = child.wait() => {
                status.ok().and_then(|s| s.code())
            }
            _ = &mut kill_rx => {
                let _ = child.kill().await;
                let _ = child.wait().await;
                None
            }
        };
        *wait_session.inner.exit_code.write().await = exit_code;
        let mut state = wait_session.inner.state.write().await;
        if *state == SessionState::Running {
            *state = SessionState::Exited;
        }
        let mut ended = wait_session.inner.ended_at.write().await;
        if ended.is_none() {
            *ended = Some(Utc::now());
        }
    });

    Ok(session)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::time::{sleep, Duration};

    #[tokio::test]
    async fn pipe_session_with_closed_stdin_finishes_without_waiting_for_input() {
        // A one-shot CLI reads stdin until EOF before it starts. A worker has no keyboard, so the
        // spawn must close stdin instead of keeping the pipe open forever.
        let manager = TerminalManager::new();
        let session = manager
            .spawn(TerminalSpawnConfig {
                program: "sh".into(),
                args: vec!["-c".into(), "read line; echo got:$line; exit 0".into()],
                working_directory: None,
                env: BTreeMap::new(),
                inherit_env: true,
                mode: TerminalMode::Pipe,
                close_stdin: true,
            })
            .await
            .expect("spawn with closed stdin");

        for _ in 0..40 {
            let snap = session.snapshot().await;
            if snap.state != SessionState::Running {
                assert_eq!(snap.exit_code, Some(0));
                assert!(session.read_history().contains("got:"));
                return;
            }
            sleep(Duration::from_millis(25)).await;
        }
        panic!("closed stdin must let a one-shot process finish");
    }

    #[tokio::test]
    async fn pipe_session_captures_output_and_exit_code() {
        let manager = TerminalManager::new();
        let session = manager
            .spawn(TerminalSpawnConfig {
                program: "sh".into(),
                args: vec!["-c".into(), "echo hello-kepler && exit 0".into()],
                working_directory: None,
                env: BTreeMap::new(),
                inherit_env: true,
                mode: TerminalMode::Pipe,
                close_stdin: false,
            })
            .await
            .expect("spawn pipe session");

        for _ in 0..40 {
            let snap = session.snapshot().await;
            if snap.state != SessionState::Running {
                assert_eq!(snap.exit_code, Some(0));
                assert!(session.read_history().contains("hello-kepler"));
                return;
            }
            sleep(Duration::from_millis(25)).await;
        }
        panic!("pipe session did not exit in time");
    }

    #[tokio::test]
    async fn pty_session_streams_output_and_resizes() {
        let manager = TerminalManager::new();
        let session = manager
            .spawn(TerminalSpawnConfig {
                program: "sh".into(),
                args: vec!["-c".into(), "echo pty-ready".into()],
                working_directory: None,
                env: BTreeMap::new(),
                inherit_env: true,
                mode: TerminalMode::Pty { rows: 24, cols: 80 },
                close_stdin: false,
            })
            .await
            .expect("spawn pty session");

        let _ = session.resize(40, 120).await;

        for _ in 0..40 {
            let snap = session.snapshot().await;
            if snap.state != SessionState::Running {
                assert_eq!(snap.exit_code, Some(0));
                assert!(session.read_history().contains("pty-ready"));
                return;
            }
            sleep(Duration::from_millis(25)).await;
        }
        panic!("pty session did not exit in time");
    }

    #[tokio::test]
    async fn terminate_stops_long_running_session() {
        let manager = TerminalManager::new();
        let session = manager
            .spawn(TerminalSpawnConfig {
                program: "sh".into(),
                args: vec!["-c".into(), "sleep 30".into()],
                working_directory: None,
                env: BTreeMap::new(),
                inherit_env: true,
                mode: TerminalMode::Pipe,
                close_stdin: false,
            })
            .await
            .expect("spawn long running session");

        session.terminate().await.expect("terminate session");
        let snap = session.snapshot().await;
        assert_eq!(snap.state, SessionState::Terminated);
    }
}
