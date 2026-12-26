//! Inside the fence of a chat there is no network. This is its only way out: a proxy address on the loopback of
//! the fence, whose every connection goes to a socket the server listens on. The server decides who is reached.

use anyhow::Context;
use tokio::net::{TcpListener, UnixStream};

/// Where the program finds the proxy. The loopback of the fence is empty, so the port is always free.
pub const PROXY: &str = "127.0.0.1:3128";

/// `SOCKET PROGRAM ARGUMENTS…`: runs the program beside the proxy and gives its exit code back.
pub async fn run(args: Vec<String>) -> anyhow::Result<i32> {
    let mut args = args.into_iter();
    let socket = args.next().context("--fenced wants a socket")?;
    let program = args.next().context("--fenced wants a program")?;
    let listener = TcpListener::bind(PROXY).await?;
    tokio::spawn(async move {
        while let Ok((mut inside, _)) = listener.accept().await {
            let socket = socket.clone();
            tokio::spawn(async move {
                if let Ok(mut outside) = UnixStream::connect(&socket).await {
                    let _ = tokio::io::copy_bidirectional(&mut inside, &mut outside).await;
                }
            });
        }
    });
    let status = tokio::process::Command::new(&program)
        .args(args)
        .status()
        .await
        .with_context(|| format!("{program} could not start"))?;
    Ok(status.code().unwrap_or(1))
}
