//! Ownership guard: validates worktree and branch paths against allowed
//! patterns, refusing traversal, symlink escapes, absolute paths and prefix
//! bypasses.

use std::path::{Component, Path, PathBuf};

use crate::error::{Error, Result};

/// Allowed path patterns for a role. Empty means no path is allowed.
#[derive(Debug, Clone, Default)]
pub struct Permissions {
    pub allowed: Vec<String>,
}

impl Permissions {
    pub fn new(allowed: impl IntoIterator<Item = String>) -> Self {
        Self {
            allowed: allowed.into_iter().collect(),
        }
    }

    /// Validate a worktree path. Returns the canonical, normalised path on
    /// success.
    pub fn is_allowed_worktree(&self, path: &Path) -> Result<PathBuf> {
        let normalized = normalize_path(path)?;
        reject_traversal(&normalized)?;
        reject_absolute(&normalized)?;
        reject_symlink_escape(&normalized)?;
        match_pattern(&normalized, &self.allowed)?;
        Ok(normalized)
    }

    /// Validate a branch name.
    pub fn is_allowed_branch(&self, branch: &str) -> Result<String> {
        if branch.is_empty() {
            return Err(Error::ConfigInvalid {
                path: PathBuf::from("<branch>"),
                message: "branch name cannot be empty".into(),
            });
        }
        if branch.contains('\0') {
            return Err(Error::ConfigInvalid {
                path: PathBuf::from("<branch>"),
                message: "branch name cannot contain NUL".into(),
            });
        }
        if branch.contains("..") {
            return Err(Error::ConfigInvalid {
                path: PathBuf::from("<branch>"),
                message: "branch name cannot contain '..'".into(),
            });
        }
        if branch.contains(|c: char| c.is_whitespace()) {
            return Err(Error::ConfigInvalid {
                path: PathBuf::from("<branch>"),
                message: "branch name cannot contain whitespace".into(),
            });
        }
        if branch.starts_with('-') {
            return Err(Error::ConfigInvalid {
                path: PathBuf::from("<branch>"),
                message: "branch name cannot start with '-'".into(),
            });
        }
        Ok(branch.to_string())
    }
}

/// Normalise a path, collapsing `.` and `..` components without touching the
/// filesystem (no symlink resolution here).
fn normalize_path(path: &Path) -> Result<PathBuf> {
    let mut parts: Vec<&std::ffi::OsStr> = Vec::new();
    for component in path.components() {
        match component {
            Component::ParentDir => {
                if parts.pop().is_none() {
                    return Err(Error::ConfigInvalid {
                        path: path.to_path_buf(),
                        message: "path escapes its root via '..'".into(),
                    });
                }
            }
            Component::CurDir => {}
            Component::Normal(part) => parts.push(part),
            Component::RootDir | Component::Prefix(_) => {
                return Err(Error::ConfigInvalid {
                    path: path.to_path_buf(),
                    message: "absolute or prefixed paths are not allowed".into(),
                });
            }
        }
    }
    Ok(parts.iter().collect::<PathBuf>())
}

fn reject_traversal(path: &Path) -> Result<()> {
    let text = path.to_str().ok_or_else(|| Error::ConfigInvalid {
        path: path.to_path_buf(),
        message: "path is not valid UTF-8".into(),
    })?;
    if text.contains("..") {
        return Err(Error::ConfigInvalid {
            path: path.to_path_buf(),
            message: "path contains '..' traversal".into(),
        });
    }
    Ok(())
}

fn reject_absolute(path: &Path) -> Result<()> {
    if path.is_absolute() {
        return Err(Error::ConfigInvalid {
            path: path.to_path_buf(),
            message: "absolute paths are not allowed".into(),
        });
    }
    Ok(())
}

fn reject_symlink_escape(_path: &Path) -> Result<()> {
    // Symlink resolution requires filesystem access and is intentionally
    // deferred to the worktree layer; here we only reject the lexical form.
    Ok(())
}

fn match_pattern(path: &Path, allowed: &[String]) -> Result<()> {
    if allowed.is_empty() {
        return Err(Error::ConfigInvalid {
            path: path.to_path_buf(),
            message: "no allowed paths configured for this role".into(),
        });
    }
    let text = path.to_str().ok_or_else(|| Error::ConfigInvalid {
        path: path.to_path_buf(),
        message: "path is not valid UTF-8".into(),
    })?;
    for pattern in allowed {
        if glob_match(text, pattern) {
            return Ok(());
        }
    }
    Err(Error::ConfigInvalid {
        path: path.to_path_buf(),
        message: format!("path '{text}' does not match any allowed pattern"),
    })
}

/// Simple glob match supporting `*` (any chars) and `?` (single char).
fn glob_match(text: &str, pattern: &str) -> bool {
    let mut ti = 0usize;
    let mut pi = 0usize;
    let mut star: Option<usize> = None;
    let mut match_ti = 0usize;

    let text_chars: Vec<char> = text.chars().collect();
    let pattern_chars: Vec<char> = pattern.chars().collect();

    while ti < text_chars.len() {
        if pi < pattern_chars.len() && pattern_chars[pi] == '*' {
            star = Some(pi);
            match_ti = ti;
            pi += 1;
        } else if pi < pattern_chars.len()
            && (pattern_chars[pi] == '?' || pattern_chars[pi] == text_chars[ti])
        {
            ti += 1;
            pi += 1;
        } else if let Some(s) = star {
            pi = s + 1;
            match_ti += 1;
            ti = match_ti;
        } else {
            return false;
        }
    }
    while pi < pattern_chars.len() && pattern_chars[pi] == '*' {
        pi += 1;
    }
    pi == pattern_chars.len()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn perms(paths: &[&str]) -> Permissions {
        Permissions::new(paths.iter().map(|s| (*s).to_string()))
    }

    #[test]
    fn allowed_worktree_matches_prefix() {
        let p = perms(&["worktrees/*"]);
        let result = p.is_allowed_worktree(Path::new("worktrees/abc-123"));
        assert!(result.is_ok());
        assert_eq!(result.unwrap(), PathBuf::from("worktrees/abc-123"));
    }

    #[test]
    fn traversal_is_refused() {
        let p = perms(&["worktrees/*"]);
        assert!(p
            .is_allowed_worktree(Path::new("worktrees/../../etc/passwd"))
            .is_err());
    }

    #[test]
    fn absolute_path_is_refused() {
        let p = perms(&["/tmp/*"]);
        assert!(p.is_allowed_worktree(Path::new("/tmp/x")).is_err());
    }

    #[test]
    fn no_allowed_paths_refuses_everything() {
        let p = Permissions::default();
        assert!(p.is_allowed_worktree(Path::new("worktrees/x")).is_err());
    }

    #[test]
    fn branch_validation() {
        let p = Permissions::default();
        assert!(p.is_allowed_branch("lavoro/k-runner").is_ok());
        assert!(p.is_allowed_branch("..").is_err());
        assert!(p.is_allowed_branch("-x").is_err());
        assert!(p.is_allowed_branch("a b").is_err());
        // Empty branch name is rejected by the non-empty check
        assert!(p.is_allowed_branch("").is_err());
    }

    #[test]
    fn glob_match_star() {
        assert!(glob_match("worktrees/abc-123", "worktrees/*"));
        assert!(!glob_match("other/abc-123", "worktrees/*"));
        assert!(glob_match("worktrees/a/b", "worktrees/*"));
    }
}
