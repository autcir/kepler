//! Kepler Creative Engine (K17).
//!
//! Manages design briefs, asset lifecycle states, provider-agnostic parallax
//! pipelines, and browser visual QA checks without fabricating missing assets.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use thiserror::Error;
use uuid::Uuid;

#[derive(Debug, Error)]
pub enum CreativeError {
    #[error("design brief title cannot be empty")]
    EmptyTitle,
    #[error("external media provider '{0}' is not configured")]
    ProviderUnavailable(String),
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AssetStage {
    Brief,
    OriginalAsset,
    ProcessedAsset,
    Output,
    Approved,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DesignBrief {
    pub id: Uuid,
    pub title: String,
    pub art_direction: String,
    pub target_routes: Vec<String>,
    pub stage: AssetStage,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisualQaReport {
    pub brief_id: Uuid,
    pub desktop_overflow: bool,
    pub mobile_overflow: bool,
    pub console_errors: usize,
    pub http_errors: usize,
    pub passed: bool,
    pub checked_at: DateTime<Utc>,
}

pub trait ParallaxProvider: Send + Sync {
    fn provider_id(&self) -> &'static str;
    fn is_configured(&self) -> bool;
}

pub struct NullParallaxProvider;

impl ParallaxProvider for NullParallaxProvider {
    fn provider_id(&self) -> &'static str {
        "none"
    }
    fn is_configured(&self) -> bool {
        false
    }
}

pub fn create_design_brief(
    title: String,
    art_direction: String,
    target_routes: Vec<String>,
) -> Result<DesignBrief, CreativeError> {
    if title.trim().is_empty() {
        return Err(CreativeError::EmptyTitle);
    }
    Ok(DesignBrief {
        id: Uuid::new_v4(),
        title,
        art_direction,
        target_routes,
        stage: AssetStage::Brief,
        created_at: Utc::now(),
    })
}

pub fn record_visual_qa(
    brief_id: Uuid,
    desktop_overflow: bool,
    mobile_overflow: bool,
    console_errors: usize,
    http_errors: usize,
) -> VisualQaReport {
    let passed = !desktop_overflow && !mobile_overflow && console_errors == 0 && http_errors == 0;
    VisualQaReport {
        brief_id,
        desktop_overflow,
        mobile_overflow,
        console_errors,
        http_errors,
        passed,
        checked_at: Utc::now(),
    }
}

pub fn generate_parallax_layers(
    provider: &dyn ParallaxProvider,
    brief: &DesignBrief,
) -> Result<Vec<String>, CreativeError> {
    if !provider.is_configured() {
        return Err(CreativeError::ProviderUnavailable(
            provider.provider_id().into(),
        ));
    }
    Ok(vec![format!("{}-layer-0", brief.id)])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn creates_brief_and_reports_unconfigured_provider_explicitly() {
        let brief = create_design_brief(
            "Product Launch".into(),
            "Editorial dark".into(),
            vec!["/".into()],
        )
        .expect("create brief");
        assert_eq!(brief.stage, AssetStage::Brief);
        assert!(!NullParallaxProvider.is_configured());
        assert!(matches!(
            generate_parallax_layers(&NullParallaxProvider, &brief),
            Err(CreativeError::ProviderUnavailable(_))
        ));

        let qa_pass = record_visual_qa(brief.id, false, false, 0, 0);
        assert!(qa_pass.passed);
        let qa_fail = record_visual_qa(brief.id, false, true, 0, 0);
        assert!(!qa_fail.passed);
    }
}
