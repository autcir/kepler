//! `kepler-hook` — git worktree lifecycle helper.
//!
//! Subcommands:
//!   create <worktree> <branch>   -> `git worktree add -B <branch> <worktree> HEAD`
//!   ensure <worktree> <branch>   -> create if missing, otherwise checkout branch
//!   remove <worktree>            -> `git worktree remove --force <worktree>`

use std::env;
use std::process::ExitCode;

fn main() -> ExitCode {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        eprintln!("usage: kepler-hook <create|ensure|remove> <worktree> [branch]");
        return ExitCode::from(2);
    }

    let command = &args[1];
    match command.as_str() {
        "create" => {
            if args.len() != 4 {
                eprintln!("usage: kepler-hook create <worktree> <branch>");
                return ExitCode::from(2);
            }
            create(&args[2], &args[3])
        }
        "ensure" => {
            if args.len() != 4 {
                eprintln!("usage: kepler-hook ensure <worktree> <branch>");
                return ExitCode::from(2);
            }
            ensure(&args[2], &args[3])
        }
        "remove" => {
            if args.len() != 3 {
                eprintln!("usage: kepler-hook remove <worktree>");
                return ExitCode::from(2);
            }
            remove(&args[2])
        }
        other => {
            eprintln!("unknown command '{other}', expected create/ensure/remove");
            ExitCode::from(2)
        }
    }
}

fn create(worktree: &str, branch: &str) -> ExitCode {
    validate_branch(branch);
    validate_worktree(worktree);
    let status = std::process::Command::new("git")
        .arg("worktree")
        .arg("add")
        .arg("-B")
        .arg(branch)
        .arg(worktree)
        .arg("HEAD")
        .status();
    match status {
        Ok(status) if status.success() => ExitCode::SUCCESS,
        Ok(status) => {
            eprintln!("git worktree add failed with exit {:?}", status.code());
            ExitCode::from(1)
        }
        Err(error) => {
            eprintln!("failed to run git worktree add: {error}");
            ExitCode::from(1)
        }
    }
}

fn ensure(worktree: &str, branch: &str) -> ExitCode {
    validate_branch(branch);
    validate_worktree(worktree);

    let exists = std::process::Command::new("git")
        .arg("rev-parse")
        .arg("--git-dir")
        .current_dir(worktree)
        .output()
        .map(|output| output.status.success())
        .unwrap_or(false);

    if exists {
        let status = std::process::Command::new("git")
            .arg("-C")
            .arg(worktree)
            .arg("checkout")
            .arg("-B")
            .arg(branch)
            .status();
        match status {
            Ok(status) if status.success() => ExitCode::SUCCESS,
            Ok(status) => {
                eprintln!("git checkout -B failed with exit {:?}", status.code());
                ExitCode::from(1)
            }
            Err(error) => {
                eprintln!("failed to run git checkout: {error}");
                ExitCode::from(1)
            }
        }
    } else {
        create(worktree, branch)
    }
}

fn remove(worktree: &str) -> ExitCode {
    validate_worktree(worktree);
    let status = std::process::Command::new("git")
        .arg("worktree")
        .arg("remove")
        .arg("--force")
        .arg(worktree)
        .status();
    match status {
        Ok(status) if status.success() => ExitCode::SUCCESS,
        Ok(status) => {
            eprintln!("git worktree remove failed with exit {:?}", status.code());
            ExitCode::from(1)
        }
        Err(error) => {
            eprintln!("failed to run git worktree remove: {error}");
            ExitCode::from(1)
        }
    }
}

fn validate_branch(branch: &str) {
    if branch.is_empty()
        || branch.contains('\0')
        || branch.contains("..")
        || branch.contains(|c: char| c.is_whitespace())
        || branch.starts_with('-')
    {
        eprintln!("refusing unsafe branch name: '{branch}'");
        std::process::exit(2);
    }
}

fn validate_worktree(worktree: &str) {
    let path = std::path::Path::new(worktree);
    if path.is_absolute() || path.starts_with("..") {
        eprintln!("refusing unsafe worktree path: '{worktree}'");
        std::process::exit(2);
    }
    for component in path.components() {
        match component {
            std::path::Component::ParentDir => {
                eprintln!("refusing traversal in worktree path: '{worktree}'");
                std::process::exit(2);
            }
            std::path::Component::RootDir | std::path::Component::Prefix(_) => {
                eprintln!("refusing absolute/prefixed worktree path: '{worktree}'");
                std::process::exit(2);
            }
            _ => {}
        }
    }
}
