//! The network of a chat that works alone. Its fence has none, so every connection comes here: the internet is
//! open, this machine and its private networks are closed, and of Kepler it reaches only what the key of an agent
//! opens. The browser with the accounts of the owner, the databases and the other services listen on this machine.

use std::io;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::path::{Path, PathBuf};
use std::time::Duration;

use tokio::io::{AsyncRead, AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpStream, UnixListener, UnixStream};

const HEAD: usize = 32 * 1024;
const PATIENCE: Duration = Duration::from_secs(20);
const REFUSED: &[u8] = b"HTTP/1.1 403 Forbidden\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n\
Kepler did not open this address. A chat that works alone reaches the internet, and not this machine or its networks.\n";

/// The folder of one turn and the listener in it. Dropping it closes both.
pub struct Gate {
    folder: PathBuf,
    listener: tokio::task::JoinHandle<()>,
}

impl Gate {
    /// `kepler` is the address of this server, such as `127.0.0.1:3001`.
    pub fn open(kepler: String) -> io::Result<Self> {
        use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
        let folder = std::env::temp_dir().join(format!("kepler-turn-{}", uuid::Uuid::new_v4()));
        std::fs::DirBuilder::new().mode(0o700).create(&folder)?;
        std::fs::create_dir(folder.join("empty"))?;
        let shell = folder.join("bash");
        std::fs::write(&shell, kepler_swarm_engine::fence::SHELL)?;
        std::fs::set_permissions(&shell, std::fs::Permissions::from_mode(0o755))?;
        let socket = UnixListener::bind(folder.join("net.sock"))?;
        let listener = tokio::spawn(async move {
            // The connections end with the turn.
            let mut open = tokio::task::JoinSet::new();
            while let Ok((inside, _)) = socket.accept().await {
                let kepler = kepler.clone();
                open.spawn(async move { serve(inside, &kepler).await });
                while open.try_join_next().is_some() {}
            }
        });
        Ok(Self { folder, listener })
    }

    pub fn folder(&self) -> &Path {
        &self.folder
    }
}

impl Drop for Gate {
    fn drop(&mut self) {
        self.listener.abort();
        let _ = std::fs::remove_dir_all(&self.folder);
    }
}

/// Where a request goes and the head to send there. Nothing is sent for `CONNECT`.
#[derive(Debug, PartialEq)]
struct Request {
    host: String,
    port: u16,
    connect: bool,
    /// It goes to Kepler itself, with the key of an agent.
    kepler: bool,
    head: String,
}

fn host_and_port(authority: &str, default: Option<u16>) -> Option<(String, u16)> {
    let (host, port) = match authority.rsplit_once(':') {
        Some((host, port)) if !port.contains(']') => (host, port.parse().ok()?),
        _ => (authority, default?),
    };
    let host = host.trim_start_matches('[').trim_end_matches(']');
    (!host.is_empty() && !host.contains('@')).then(|| (host.to_string(), port))
}

/// Reads the head of a request to a proxy. `None` is a request this gate does not pass on.
fn read_request(head: &str, kepler: &str) -> Option<Request> {
    let mut lines = head.split("\r\n");
    let mut first = lines.next()?.split(' ');
    let (method, target, version) = (first.next()?, first.next()?, first.next()?);
    if method == "CONNECT" {
        let (host, port) = host_and_port(target, None)?;
        return Some(Request {
            host,
            port,
            connect: true,
            kepler: false,
            head: String::new(),
        });
    }
    let rest = target.strip_prefix("http://")?;
    let (authority, path) = rest.find('/').map_or((rest, "/"), |at| rest.split_at(at));
    let (host, port) = host_and_port(authority, Some(80))?;
    let mut keys = Vec::new();
    // One request for each connection: the next one is read here again, and not by who is behind.
    let mut sent = format!("{method} {path} {version}\r\nConnection: close\r\n");
    for line in lines.filter(|line| !line.is_empty()) {
        let (name, value) = line.split_once(':')?;
        match name.to_ascii_lowercase().as_str() {
            "connection" | "proxy-connection" | "keep-alive" | "upgrade" => continue,
            "authorization" => keys.push(value.trim()),
            // The way in for a page, which an agent is not.
            "cookie" if authority == kepler => return None,
            _ => {}
        }
        sent.push_str(line);
        sent.push_str("\r\n");
    }
    sent.push_str("\r\n");
    let kepler = authority == kepler;
    let agent = |key: &&str| {
        key.strip_prefix("Bearer ")
            .is_some_and(crate::auth_delegated::is_ours)
    };
    if kepler && !(keys.len() == 1 && keys.iter().all(agent)) {
        return None;
    }
    Some(Request {
        host,
        port,
        connect: false,
        kepler,
        head: sent,
    })
}

/// An address of the internet, and not of this machine, its networks or a cloud's own service.
fn public(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(ip) => {
            let [a, b, c, _] = ip.octets();
            !(ip.is_loopback()
                || ip.is_private()
                || ip.is_link_local()
                || ip.is_unspecified()
                || ip.is_multicast()
                || ip.is_broadcast()
                || ip.is_documentation()
                || a == 0
                || a >= 240
                || (a == 100 && (64..128).contains(&b))
                || (a == 192 && b == 0 && c == 0)
                || (a == 198 && (18..20).contains(&b)))
        }
        IpAddr::V6(ip) => {
            let parts = ip.segments();
            // An address that carries an older one inside is judged by that one.
            let inside = ip.to_ipv4_mapped().or_else(|| match parts {
                [0x64, 0xff9b, 0, 0, 0, 0, high, low] => {
                    Some(Ipv4Addr::from((u32::from(high) << 16) | u32::from(low)))
                }
                [0x2002, high, low, ..] => {
                    Some(Ipv4Addr::from((u32::from(high) << 16) | u32::from(low)))
                }
                _ => None,
            });
            match inside {
                Some(ip) => public(IpAddr::V4(ip)),
                // `2000::/3` is all that is given out, and part of it is for examples.
                None => {
                    (parts[0] & 0xe000) == 0x2000 && !(parts[0] == 0x2001 && parts[1] == 0x0db8)
                }
            }
        }
    }
}

async fn read_head(from: &mut (impl AsyncRead + Unpin)) -> io::Result<Option<(String, Vec<u8>)>> {
    let mut read = Vec::new();
    loop {
        if let Some(end) = read.windows(4).position(|part| part == b"\r\n\r\n") {
            let body = read.split_off(end + 4);
            return Ok(String::from_utf8(read).ok().map(|head| (head, body)));
        }
        if read.len() > HEAD || from.read_buf(&mut read).await? == 0 {
            return Ok(None);
        }
    }
}

async fn reach(request: &Request) -> Option<TcpStream> {
    let found = tokio::net::lookup_host((request.host.as_str(), request.port))
        .await
        .ok()?;
    let found: Vec<SocketAddr> = found
        .filter(|address| request.kepler || public(address.ip()))
        .collect();
    // The addresses that were looked at, not the name again: it could answer another one now.
    TcpStream::connect(found.as_slice()).await.ok()
}

async fn serve(mut inside: UnixStream, kepler: &str) {
    let asked = async {
        let (head, body) = read_head(&mut inside).await.ok()??;
        let request = read_request(&head, kepler)?;
        let outside = reach(&request).await?;
        Some((request, body, outside))
    };
    let Ok(Some((request, body, mut outside))) = tokio::time::timeout(PATIENCE, asked).await else {
        let _ = inside.write_all(REFUSED).await;
        return;
    };
    let begun = if request.connect {
        inside.write_all(b"HTTP/1.1 200 OK\r\n\r\n").await
    } else {
        outside.write_all(request.head.as_bytes()).await
    };
    if begun.is_ok() && outside.write_all(&body).await.is_ok() {
        let _ = tokio::io::copy_bidirectional(&mut inside, &mut outside).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEPLER: &str = "127.0.0.1:3001";

    #[test]
    fn only_the_internet_is_public() {
        for closed in [
            "127.0.0.1",
            "10.1.2.3",
            "172.16.0.1",
            "192.168.1.1",
            "169.254.169.254",
            "100.100.1.1",
            "0.0.0.0",
            "::1",
            "::",
            "fe80::1",
            "fd00::1",
            "::ffff:127.0.0.1",
            "::ffff:10.0.0.1",
            "64:ff9b::7f00:1",
            "2002:7f00:1::",
            "2001:db8::1",
        ] {
            assert!(!public(closed.parse().expect(closed)), "{closed}");
        }
        for open in [
            "1.1.1.1",
            "100.128.0.1",
            "2606:4700::1111",
            "::ffff:1.1.1.1",
        ] {
            assert!(public(open.parse().expect(open)), "{open}");
        }
    }

    #[test]
    fn kepler_opens_only_to_the_key_of_an_agent() {
        let ask = |lines: &str| {
            let head = format!(
                "GET http://{KEPLER}/api/v1/goals HTTP/1.1\r\nHost: {KEPLER}\r\n{lines}\r\n"
            );
            read_request(&head, KEPLER)
        };
        let good =
            ask("Authorization: Bearer kcli.a.b\r\nConnection: keep-alive\r\n").expect("agent");
        assert!(
            good.kepler
                && good
                    .head
                    .starts_with("GET /api/v1/goals HTTP/1.1\r\nConnection: close\r\n")
        );
        assert!(!good.head.contains("keep-alive"));
        assert_eq!(ask(""), None, "nobody");
        assert_eq!(ask("Authorization: Bearer person\r\n"), None);
        assert_eq!(
            ask("Authorization: Bearer kcli.a\r\nAuthorization: Bearer person\r\n"),
            None
        );
        assert_eq!(
            ask("Authorization: Bearer kcli.a\r\nCookie: session=1\r\n"),
            None
        );
        // A tunnel hides what is asked, so it is one more address of this machine.
        let tunnel =
            read_request(&format!("CONNECT {KEPLER} HTTP/1.1\r\n\r\n"), KEPLER).expect("tunnel");
        assert!(!tunnel.kepler);
        assert_eq!(read_request("GET / HTTP/1.1\r\n\r\n", KEPLER), None);
    }

    #[tokio::test]
    async fn a_service_of_this_machine_is_not_reached() {
        let service = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .expect("service");
        let port = service.local_addr().expect("address").port();
        let gate = Gate::open(KEPLER.into()).expect("gate");
        for asked in [
            format!("CONNECT 127.0.0.1:{port} HTTP/1.1\r\n\r\n"),
            format!("CONNECT localhost:{port} HTTP/1.1\r\n\r\n"),
            format!("GET http://localhost:{port}/json HTTP/1.1\r\nHost: x\r\n\r\n"),
        ] {
            let mut inside = UnixStream::connect(gate.folder().join("net.sock"))
                .await
                .expect("socket");
            inside.write_all(asked.as_bytes()).await.expect("ask");
            let mut answer = String::new();
            inside.read_to_string(&mut answer).await.expect("answer");
            assert!(answer.starts_with("HTTP/1.1 403"), "{asked}: {answer}");
        }
        let reached = tokio::time::timeout(Duration::from_millis(200), service.accept()).await;
        assert!(reached.is_err(), "the service was reached");
        let folder = gate.folder().to_path_buf();
        drop(gate);
        assert!(!folder.exists());
    }

    #[tokio::test]
    async fn an_agent_reaches_kepler_with_one_request() {
        let service = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .expect("service");
        let address = service.local_addr().expect("address").to_string();
        let gate = Gate::open(address.clone()).expect("gate");
        let mut inside = UnixStream::connect(gate.folder().join("net.sock"))
            .await
            .expect("socket");
        let asked = format!("POST http://{address}/x HTTP/1.1\r\nAuthorization: Bearer kcli.a\r\nContent-Length: 2\r\n\r\nhi");
        inside.write_all(asked.as_bytes()).await.expect("ask");
        let (mut kepler, _) = service.accept().await.expect("reached");
        let (head, body) = read_head(&mut kepler).await.expect("read").expect("head");
        assert!(head.starts_with("POST /x HTTP/1.1\r\n"), "{head}");
        assert_eq!(body, b"hi");
    }
}
