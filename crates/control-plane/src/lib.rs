//! Kepler control plane.
//!
//! The crate exposes the HTTP router, the OpenAPI document and the application
//! state. Binaries live in `src/bin`: `kepler-api` serves the API and
//! `export-openapi` writes the contract used by the web client.

pub mod agents;
pub mod api;
pub mod auth;
pub mod brain;
pub mod domain;
pub mod error;
pub mod openapi;
pub mod orchestrator;
pub mod state;
pub mod swarm;
pub mod workflow;
