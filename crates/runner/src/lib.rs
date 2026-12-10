//! Kepler agent runtime.
//!
//! `kepler-runner` executes tasks with real agents inside isolated git
//! worktrees, then reports the outcome back to the Kepler control plane over
//!! HTTP. Herdr worktree and pane lifecycle is managed through the local
//! socket API (`HERDR_SOCKET_PATH` or `~/.config/herdr/herdr.sock`).

pub mod client;
pub mod command;
pub mod config;
pub mod error;
pub mod herdr_socket;
pub mod permissions;
pub mod profile;
pub mod runner;

pub use error::{Error, Result};
pub use herdr_socket::Herdr;
pub use profile::{EnvValue, LaunchProfile};
pub use runner::{Runner, TaskVerdict};
