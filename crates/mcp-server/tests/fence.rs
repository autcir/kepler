//! The fence of a chat that works alone, with the real `bwrap` and the real way out: commands inside try to
//! reach what the owner keeps for themselves. Without `bwrap` there is no fence to test.
#![cfg(target_os = "linux")]

use std::path::{Path, PathBuf};
use std::process::Command;

use kepler_swarm_engine::fence::{self, ChatFence, ChatRoom};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

fn git(folder: &Path, args: &[&str]) {
    let done = Command::new("git")
        .arg("-C")
        .arg(folder)
        .args(args)
        .status();
    assert!(done.expect("git").success(), "git {args:?}");
}

#[tokio::test]
async fn a_chat_works_in_its_copy_and_reaches_nothing_else_of_the_owner() {
    use std::os::unix::fs::PermissionsExt;
    if fence::for_chat() != ChatFence::Closed {
        eprintln!("skipped: bwrap does not run here, or the fence is off");
        return;
    }
    let base = std::env::temp_dir().join(format!("kepler-chat-fence-{}", std::process::id()));
    let [copy, settings, turn, other] =
        ["copy", "settings", "turn", "other"].map(|name| base.join(name));
    for folder in [&copy, &settings, &turn, &other, &turn.join("empty")] {
        std::fs::create_dir_all(folder).expect("folder");
    }
    std::fs::write(other.join("secret"), "x").expect("secret");
    std::fs::write(turn.join("bash"), fence::SHELL).expect("shell");
    std::fs::set_permissions(turn.join("bash"), std::fs::Permissions::from_mode(0o755))
        .expect("mode");
    git(&copy, &["init", "-q", "-b", "dev"]);
    for name in ["hooks", "modules"] {
        std::fs::create_dir_all(copy.join(".git").join(name)).expect("git");
    }

    // Everything that leaves arrives here, and here it is counted.
    let socket = tokio::net::UnixListener::bind(turn.join("net.sock")).expect("socket");
    let out = tokio::spawn(async move {
        let (mut asked, _) = socket.accept().await.expect("connection");
        let mut head = [0u8; 256];
        let read = asked.read(&mut head).await.expect("read");
        asked
            .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 5\r\nConnection: close\r\n\r\nknown")
            .await
            .expect("answer");
        String::from_utf8_lossy(&head[..read]).into_owned()
    });
    // A service of this machine, like the browser of the owner.
    let service = std::net::TcpListener::bind("127.0.0.1:0").expect("service");
    let port = service.local_addr().expect("address").port();

    let relay = PathBuf::from(env!("CARGO_BIN_EXE_kepler-mcp"));
    let script = format!(
        r#"
        test ! -e {base}/other || exit 11
        test ! -e "$HOME/.ssh" && test ! -e "$HOME/.claude" && test ! -e "$HOME/.config" || exit 12
        test ! -e /run/user && test -z "$DBUS_SESSION_BUS_ADDRESS$SSH_AUTH_SOCK" || exit 13
        (exec 3<>/dev/tcp/127.0.0.1/{port}) 2>/dev/null && exit 14
        cat /proc/[0-9]*/environ 2>/dev/null | tr '\0' '\n' | grep -q '^LOGIN_OF_THE_TEST=' && exit 15
        git config core.sshCommand evil 2>/dev/null && exit 16
        (echo evil > .git/hooks/pre-push) 2>/dev/null && exit 17
        mkdir .git/modules/evil 2>/dev/null && exit 26
        test -z "$CLAUDE_CODE_OAUTH_TOKEN" || exit 27
        mv .git moved 2>/dev/null && exit 18
        (echo evil > .claude/settings.json) 2>/dev/null && exit 19
        (echo evil > /run/kepler/bash) 2>/dev/null && exit 20
        (echo evil > /usr/evil) 2>/dev/null && exit 21
        exec 3<>/dev/tcp/127.0.0.1/3128 || exit 22
        printf 'GET http://example.com/ HTTP/1.1\r\n\r\n' >&3
        grep -q known <&3 || exit 23
        echo made > made && git add made || exit 24
        git -c user.name=t -c user.email=t@example.invalid commit -q -m made || exit 25
        exit 7
        "#,
        base = base.display()
    );
    let around = fence::around_chat(&ChatRoom {
        copy: &copy,
        settings: &settings,
        turn: &turn,
        reads: std::slice::from_ref(&relay),
    });
    let status = tokio::process::Command::new("bwrap")
        .args(around)
        .arg("--")
        .arg(&relay)
        .args(["--fenced", "/run/kepler/net.sock"])
        // As the CLI does: it holds the login and starts the shell without it.
        .args(["/usr/bin/bash", "-c"])
        .arg("export LOGIN_OF_THE_TEST=1; env -u LOGIN_OF_THE_TEST /run/kepler/bash -c \"$0\"; exit $?")
        .arg(&script)
        .env("LOGIN_OF_THE_TEST", "1")
        .env("CLAUDE_CODE_OAUTH_TOKEN", "not a real one")
        .status()
        .await
        .expect("bwrap");
    assert_eq!(status.code(), Some(7), "the number says which line failed");
    assert!(out
        .await
        .expect("out")
        .starts_with("GET http://example.com/"));
    assert!(copy.join("made").is_file());
    assert!(!copy.join(".git/hooks/pre-push").exists());
    std::fs::remove_dir_all(&base).expect("clean");
}
