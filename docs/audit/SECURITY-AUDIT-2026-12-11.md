# Kepler security audit — PC Omarchy/Arch

Date: 2026-12-11, aggiornato il 2026-12-12 (chiusura S-1 e S-3).
Base: repo kepler (`lavoro/chiudi-audit-ui`), host `[omesso]` (Omarchy/Arch, kernel `[omesso]`).
Scope: tutto il PC — firewall, SSH, Docker, PostgreSQL, AnyDesk, sudo, sysctl — più il repo kepler
(Rust control plane, desktop Electron, deploy Docker).

Metodo: lettura del codice su questo commit, prove sul percorso reale (`ss`, `docker inspect`,
`psql`, `sshd_config`, `nftables.conf`, `pg_hba.conf`, `sudo -l`), prove di autenticazione sul DB.
Ogni finding porta il file e la riga che lo provano. Dove una prova richiede root (regole nft vive,
`sshd -T`, `/etc/sudoers` completo) è detto.

Questo documento è pubblicato senza identificativi e senza password: al loro posto c'è `[omesso]`.
Chi ha bisogno del valore lo legge dalla cassaforte, non da qui.

## 0. Stato al 12/12/2026

| finding | stato | come è chiuso | prova |
|---|---|---|---|
| S-1 / DB-1: Postgres su `0.0.0.0:5432` con password debole | **chiuso** | container ricreato con `127.0.0.1:5432`, password ruotata e messa in cassaforte, compose riscritto | `ss -ltn` mostra solo `127.0.0.1:5432`; il vecchio `PGPASSWORD` dal gateway docker dà `password authentication failed` |
| S-3: AnyDesk root su `0.0.0.0:7070` | **mitigato** | regola `nft` in `inet anydesk_guard`: la 7070 accetta solo da `lo` e `tailscale0`, il resto è scartato e contato. Persistente via drop-in su `anydesk.service` | `nft list table inet anydesk_guard` con contatore che cresce; da un container la 7070 non risponde, da loopback sì |
| `kepler-api` con `DATABASE_URL` di default (password vecchia) | **chiuso** | il binario non indovina più il database: senza `DATABASE_URL` esce con errore. Il processo debug del 11/12 è stato fermato | `bin/kepler-api.rs`, test in `crates/control-plane` |
| K-7 / K-8 / C-1: credenziale desktop | **chiuso** | confronto a tempo costante (`sha2` + XOR su Rust, `timingSafeEqual` su Node), credenziale vuota rifiutata, `desktop/session` dietro il guard | `desktop/src/main/commandCenterWorkerApi.test.ts` (6 casi), test `api::auth` in Rust |

Da fare ancora: il firewall vivo (K-1), Dockerfile non-root (C-6), `sanitize_secrets` (R-2),
`cargo audit` (DEP-2), fail2ban e auditd (U-1, U-2).

Come si ricontrolla la parte chiusa:

```bash
ss -ltn | grep 5432                       # solo 127.0.0.1
PGPASSWORD="[password dalla cassaforte]" \
  psql -h 127.0.0.1 -U postgres -d kepler -c 'select 1'
nft list table inet anydesk_guard         # richiede root
systemctl show anydesk -p ExecStartPre    # la regola viene riapplicata a ogni avvio
```

Il compose del database è anche in un repository privato: se il file sparisce di nuovo dal disco,
il container si ricrea da lì.

## 1. Executive summary

Il PC ha una superficie d'attacco grande e un perimetro quasi tutto su localhost o LAN privata
(Tailscale, AnyDesk). Le cose che funzionano bene sono molte: SUID puliti, sysctl ragionevoli,
`pg_hba` con scram sulla LAN, token desktop in memoria, CSP stringente, SQL parametrico,
`env_clear()` nei benchmark. Le falle vere, in ordine di peso:

1. **`0.0.0.0:5432`** — l'unico DB kepler vivo (`[container]`) era pubblicato su tutte le
   interfacce con una password di una parola sola, uguale al nome dell'utente. La LAN arrivava in
   scram, ma la password era debole e nota. Era il finding più serio del giro, chiuso il 12/12
   (vedi §0).
2. **Nessun firewall vivo** — `nftables.service` è **disabled**, `/etc/nftables.conf` esiste (policy
   drop, solo ssh+icmp) ma non viene applicato. `ufw` attivo ma il ruleset non si legge senza root.
   `ip_forward=1`. L'11/12 il PC era raggiungibile su 28 porte, quasi tutte `0.0.0.0`; il 12/12,
   a servizi di sviluppo spent, ne restano due (`0.0.0.0:7070` e `[::]:7070`, AnyDesk, ora
   filtrate dalla regola di S-3) e nessun `sshd` in ascolto. Il buco K-1 resta: senza un firewall
   vivo basta che un processo di sviluppo si metta in ascolto perché la porta sia raggiungibile.
3. **AnyDesk 8.1.1 come root** su `0.0.0.0:7070` (TLS, `certificate required`). Processo root non
   visibile senza sudo. È la superficie remota più esterna del PC.
4. **Docker.sock root:docker, l'utente di lavoro nel gruppo docker** → root via socket senza password.
5. **`cargo audit` non installato** sul workspace Rust; `pnpm audit` sul desktop dà 1 high (`ws`).
6. **`desktop_session`** confrontava la credential con `==` e il worker desktop con `!==`, e il guard
   accettava una credential vuota. Chiuso il 12/12: confronto a tempo costante sui due lati,
   credenziale vuota rifiutata, `desktop/session` dietro lo stesso guard con un test che prova il 403
   senza header e con header errato.
7. **Il Dockerfile del control plane non ha `USER` non-root**; `KEPLER_HOST` default `0.0.0.0`.
8. **Fail2ban, auditd, AppArmor tutti inactive**; kptr_restrict=0.

Il rischio reale è concentrato in: LAN (5432 con password debole, AnyDesk), e il workspace kepler
(esposizione 0.0.0.0, assenza di rate limit, credenziali desktop). Il resto è hardening.

## 2. Superficie di rete (porte in ascolto)

`ss -tulpnH`: 28 listener. Le che contano:

| Porta | Bind | Processo | Note |
|---|---|---|---|
| 5432 | `0.0.0.0` + `[::]` (all'11/12) | docker-proxy → `[container]` | **Postgres kepler, password di una parola sola; dal 12/12 solo `127.0.0.1`** |
| 7070 | `0.0.0.0` (root) | AnyDesk 8.1.1 (MainPID `[omesso]`) | TLS, `certificate required`; dal 12/12 solo loopback e tailnet |
| 4180 | `*` | next-server v16.4.5 (`[altro progetto]`) | pid `[omesso]`, cwd `[percorso omesso]` |
| 443/10443/8443/8444/61470 | tailscale0 | tailscaled | tunnel |
| 1919 | loopback | openvidia | locale |
| 631 | cups | cupsd | stampa |
| 3333 | loopback | ssh tunnel | |
| 55432 | `127.0.0.1` | docker-proxy → `[container]` | pgvector pg17 |
| `[effimera]` | `127.0.0.1` | kepler desktop (Electron, pid `[omesso]`) | worker express |

`8080` **non è in ascolto**: `kepler-api` (control-plane Rust) è spento; il desktop usa il BFF
express embedded. Il compose kepler pubblica 5433/8080/3000 ma `docker compose ps` è vuoto.

**Finding S-1 (alto, chiuso il 12/12).** `[container]` su `0.0.0.0:5432`. È l'unico binder su 5432
(l'altro container è Exited, exit 0). `docker inspect` dava `POSTGRES_USER=postgres`,
`POSTGRES_PASSWORD=[omesso: una parola sola]`, `POSTGRES_DB=kepler`. `pg_hba.conf`:
`host all all all scram-sha-256` (le righe `local`/loopback `trust` non coprivano il traffico del
docker-proxy, che arriva dal gateway della rete bridge). Prova reale di allora:
`psql` con la password di allora su `127.0.0.1:5432` → `select 1` OK. Da LAN bastava quella
password. Il container era un **orfano**: il suo compose file non esisteva più sul disco (solo la label
docker), restart `unless-stopped`.

Chiusura del 12/12: compose riscritto con `127.0.0.1:5432:5432` e la password presa da una
variabile d'ambiente, container
ricreato sullo stesso volume, `ALTER USER postgres PASSWORD` con un valore nuovo di 48 hex messo in
cassaforte. La vecchia password ora fallisce dal gateway docker (percorso in scram), la nuova passa,
e la porta risponde solo su loopback. Il dump pre-modifica è stato fatto fuori dal repo (88 KB) e non serve più.

**Finding S-2 (medio).** `4180` su `*` (un altro progetto sul PC). Superficie web esposta su LAN,
fuori dal perimetro kepler ma dentro il PC.

**Finding S-3 (medio, mitigato il 12/12).** AnyDesk su `0.0.0.0:7070`, id dell'installazione
`[omesso: è tutto ciò che serve per provare a connettersi]`, service `User=root`, active. TLS
risponde `certificate required`, HTTP `Empty reply`. Confermato come AnyDesk da `--get-id` +
`--version` (8.1.1) + service. Superficie remota più esterna del PC.

Mitigazione del 12/12: tabella `inet anydesk_guard` con una sola regola,
`tcp dport 7070 iifname != "lo" iifname != "tailscale0" counter drop`. Le connessioni che arrivano
dall'internet o dalla LAN vengono scartate e contate; restano possibili il loopback e la tailnet, e
le sessioni via relay restano perché la connessione al relay parte in uscita. La regola si riapplica
a ogni avvio del servizio con un drop-in `ExecStartPre` su `anydesk.service`
(`/etc/nftables.d/anydesk-inbound.nft`, `/etc/systemd/system/anydesk.service.d/50-inbound-guard.conf`).
Prova: il contatore della regola cresce a ogni tentativo da un container, da loopback la porta
risponde. Nota: non sono riuscito a provare da un host esterno vero (nessun'altra macchina sulla
stessa LAN), quindi la prova esterna resta da fare.

**Finding S-4 (basso).** Tailscale su 5 interfacce + 631 (cups) + 1919 (openvidia). cups e
openvidia sono locali, accettabili. Tailscale è il canale di gestione.

## 3. Firewall e kernel

- `nftables.service`: **disabled**. `/etc/nftables.conf` esiste (policy drop, solo ssh+icmp) ma non
  viene applicato all'avvio. `nft list ruleset` e `iptables -L` richiedono root per la prova.
- `ufw`: attivo, `ufw status` vuoto senza root. Non si vede se filtra davvero.
- `net.ipv4.ip_forward=1`: il PC fa da router (probabilmente Tailscale/Docker).
- `nftables.service` disabled + `ip_forward=1` + 28 listener `0.0.0.0` l'11/12 (due il 12/12, con
  i servizi di sviluppo spent): **il perimetro è la LAN**.

**Finding K-1 (alto).** Nessun firewall verificato. `/etc/nftables.conf` è scritto ma il servizio è
disabled: il ruleset buono non entra in piedi. Se il PC è su una LAN domestica o un VPS senza
firewall a monte, ogni porta `0.0.0.0` è aperta. Fix: `systemctl enable --now nftables` con il
ruleset esistente (o ufw con regole esplicite), poi `nft list ruleset` per prova.

Stato al 12/12: `nftables.service` è ancora disabled e l'unica regola viva è `inet anydesk_guard`
(S-3). Le porte `0.0.0.0` sono due, quindi il danno oggi è piccolo, ma il buco è di impianto: il
prossimo `npm run dev` o `kepler-api` in ascolto su `0.0.0.0` è raggiungibile senza che nessuno
decida niente. Non ho acceso `nftables.service` con `/etc/nftables.conf`: quel file è policy drop
con solo ssh e icmp, e senza regole per `tailscale0`, loopback e le reti docker taglierebbe il
traffico di Tailscale e dei container, con il rischio di restare fuori dalla macchina. Serve un
ruleset scritto per questa macchina, provato interfaccia per interfaccia.

**Sysctl** (buoni quasi tutti): `rp_filter=1`, `accept_redirects=0`, `randomize_va_space=2`,
`dmesg_restrict=1`, `yama=1`, `unprivileged_bpf_disabled=2`.
**Finding K-2 (basso).** `kptr_restrict=0` (kernel pointer visibili in `/proc` a utenti non
root) e `ip_forward=1` senza firewall. `zz-local-memory.conf` locale con `swappiness=100`.

## 4. SSH, utenti, sudo, fail2ban

- `sshd_config` minimale + drop-in `99-archlinux.conf` (`KbdInteractive no`, `UsePAM yes`).
  `sshd -T` richiede root.
- Utenti con shell: quelli standard del sistema più l'utente di lavoro e quello della CI.
  `/etc/shadow` e
  `/etc/gshadow` root:root 600.
- SSH keys: `~/.ssh` con 4 pem 600, `google_compute_engine` 600 (non in git),
  `authorized_keys` con 1 chiave. Pem world-readable solo in una cache di test (CA di prova,
  accettabile).
- `sudo`: l'utente di lavoro ha `(ALL) ALL` + NOPASSWD per asdcontrol/omarchy-*. `sudo -l` (con cache) mostra
  `secure_path`, `passwd_tries=10`, `timestamp_timeout=10`, NOPASSWD su asdcontrol e
  omarchy-*. **`/etc/sudoers` 5031 byte, `sudoers.d/` non leggibile senza root** (permesso negato
  alla directory): c'è altro dentro.
- **Fail2ban inactive, auditd inactive, AppArmor inactive.** SUID ~24 binari standard (nessuno
  anomalo). World-writable in /etc: nessuno.

**Finding U-1 (medio).** `fail2ban` inactive: brute force su SSH (e su AnyDesk) senza ban.
**Finding U-2 (medio).** `auditd` inactive: niente traccia di cosa cambia root o di quale
processo ascolta. `AppArmor` inactive: nessun confinamento dei demone.
**Finding U-3 (basso).** `/etc/sudoers.d/` non leggibile senza root: da verificare (potrebbe
contenere regole extra). L'utente di lavoro ha `(ALL) ALL` = root a scelta.

## 5. Docker

- `/var/run/docker.sock` `root:docker`, l'utente di lavoro nel gruppo docker → **root via socket**
  senza password. È il canale di elevazione più diretto del PC.
- Container: `[container]` (postgres:16-alpine, all'11/12 `0.0.0.0:5432`,
  `POSTGRES_PASSWORD=[omesso]`; dal 12/12 `127.0.0.1:5432` e password ruotata),
  `[container]` (pgvector pg17, `127.0.0.1:55432`, un ruolo applicativo,
  `POSTGRES_PASSWORD=[omesso: 32 hex, leggibile in docker inspect]`),
  un terzo container (Exited).

**Finding D-1 (alto).** `docker.sock` → root. Chiunque ottenga l'utente di lavoro (o un processo nel gruppo
docker) monta `/` e diventa root. È intrinseco al design (serve per il lavoro) ma va documentato
nel model e il sock va trattato come un secret.
**Finding D-2 (medio).** `[container]`: password in chiaro in `docker inspect`
(`POSTGRES_PASSWORD`). `pg_hba` con `trust` su localhost + `scram-sha-256` su LAN, stesso shape di
[container]. Ruoli login: uno solo. La password è in `docker inspect`, leggibile da chi sta nel
gruppo docker.

## 6. PostgreSQL kepler (il DB vivo)

Riepilogo: il DB kepler **vivo è `[container]`** su 5432, non quello spento che il compose
descriveva. `kepler-api` (control plane) è
spento (8080 libero), il desktop usa il BFF express.

**Finding DB-1 (alto, chiuso il 12/12).** `0.0.0.0:5432` + password di una parola sola. See S-1.
**Finding DB-2 (basso).** `pg_hba` `trust` su local/127/::1/replication (in `[container]`):
qualsiasi processo locale con uid mapped entra senza password. Accettabile su loopback ma va
saputo. Nel container kepler le righe `local` sono `trust` e il traffico del docker-proxy arriva dal
gateway della rete bridge, quindi passa in scram.
**Finding DB-3 (basso).** Un solo ruolo login per database, nessun ruolo applicativo
separato per kepler: il control plane si connette come superuser.

## 7. Codice kepler — control plane (Rust)

### 7.1 `api/auth.rs` — register/login/logout/me + desktop_session

`desktop_session` confronta `KEPLER_DESKTOP_CREDENTIAL` con gli header
`x-kepler-desktop-credential` / `x-vdo-desktop`, poi `issue_desktop_session()` crea/finda
`local-owner@kepler.local` con password random e session 7 giorni.

**Finding C-1 (medio, chiuso il 12/12).** Il confronto era `==`, non constant-time. Ora entrambi i
lati passano da SHA-256 e il confronto è un XOR accumulato su 32 byte: la lunghezza del valore
inviato non cambia il numero di giri e non c'è short-circuit. Nessuna dipendenza nuova: `sha2` era
già nel crate.
**Finding C-2 (basso).** `local-owner@kepler.local` con password random: l'owner desktop non ha
un percorso di revoca pulito (token 7 giorni).

### 7.2 `api/mod.rs` — CORS

`KEPLER_CORS_ORIGIN` env, default `http://localhost:3000`, `Vary: Origin`. Nessun rate limit su
register/login (nessun throttle). SECURITY.md lo dichiara come limitazione nota ("no login rate
limiting yet").

**Finding C-3 (medio).** Nessun rate limiting su login/register: brute force possibile se il
control plane è esposto. Insieme a S-1 (5432 LAN) il modello è "trusted operator network".
**Finding C-4 (basso).** CORS default `http://localhost:3000`: se si cambia host web senza
aggiornare l'env, la allowlist resta localhost. Da fissare in operator guidance (già fatto in
SECURITY.md).

### 7.3 `guards.rs` — per-tenant

`ensure_*_access` per organization_id. Buono: ogni risorsa è scoped per tenant. SQLx
parametrizzato, niente SQL costruito a mano. **Punto buono.**

### 7.4 `bin/kepler-api.rs` — bind e DATABASE_URL

`DATABASE_URL` non ha più un default: senza la variabile il binario esce con errore e un messaggio,
perché un database indovinato significa una password scritta nel codice. `KEPLER_HOST` default
**`0.0.0.0`**, `KEPLER_PORT` default 8080.

**Finding C-5 (medio).** Bind `0.0.0.0:8080` di default: senza compose che pubblica su 127.0.0.1
il control plane si espone da solo. In compose è corretto (`127.0.0.1:8080`), ma il default del
binario è largo.

### 7.5 Dockerfile (control plane)

`rust:1.99-slim` builder → `debian:bookworm-slim` runtime, **senza `USER` non-root**, EXPOSE 8080.
`web/Dockerfile`: `node:24-alpine` builder → `nginx:1.27-alpine`, senza `USER`.

**Finding C-6 (medio).** nginx e il runtime girano come root (no `USER`). `web/nginx.conf` ha CSP
stringente (`default-src 'self'; script-src 'self'; ...`) e `X-Frame-Options DENY`: buono il
layer, ma il processo è root.

### 7.6 `crates/runner/src/permissions.rs`

Guard path/branch (reject traversal/absolute/symlink-less, glob match manuale).
`reject_symlink_escape` è un **no-op** (rimandato al layer worktree).

**Finding R-1 (basso).** `reject_symlink_escape` no-op: la difesa symlink vive solo nel layer
worktree (`kepler-hook` con `validate_worktree`/`validate_branch`, che rifiuta
absolute/traversal/whitespace/`-` iniziale). Accettabile se il layer worktree è sempre nel
percorso.

### 7.7 `crates/agent-runtime/src/lib.rs` — env

`build_sanitized_env` filtra `DATABASE_URL`, `POSTGRES_PASSWORD`, `KEPLER_*`, `*_SECRET`,
`*_PASSWORD`, `*_PRIVATE_KEY`. **Ma `sanitize_secrets=false` di default** → eredita tutto
l'ambiente del processo.

**Finding R-2 (medio).** `sanitize_secrets=false` default: i secret del control plane passano
all'invocazione agent se non si attiva il flag. `is_sensitive_env_key` esiste e funziona; è il
default che non lo usa.

### 7.8 Crate con exec (superficie)

- `research-engine/src/lib.rs`: `run_timed_benchmark` fa `Command::new(program)` con `env_clear()`
  e ri-passa solo PATH. **Buono**: i benchmark non vedono i secret.
- `terminal-engine/src/lib.rs:481`: `Command::new(&config.program)` — program da config, è un
  terminatore, atteso.
- `agent-discovery/src/lib.rs:633`: `probe_binary_version` esegue il binario trovato in PATH con
  timeout. È il probe di discovery, atteso.
- `knowledge-engine`, `swarm-engine/worktree.rs`, `runner`: `git` con argv validato. **Puliti.**

**Finding R-3 (basso).** `agent-discovery` probe di binari in PATH: se un PATH è manomesso si
esegue un binario ostile. Superficie standard del discovery, da sapere.

## 8. Desktop Electron

### 8.1 `commandCenterWorker.ts` — BFF loopback

express su `127.0.0.1:0` (porta effimera). Il costruttore dell'app è ora in
`commandCenterWorkerApi.ts`, così un test la avvia sulla stessa porta effimera e prova i percorsi che
proverebbe un processo locale. L'header `x-vdo-desktop` passa da `timingSafeStringEqual` e una
credenziale vuota non apre niente.

**Finding K-7 (alto, desktop, chiuso il 12/12, con una correzione al finding).** Il finding diceva
che `desktop/session` emetteva un token **senza verifica**. Riletto il codice, il middleware
`api.use(PREFIX, …)` era già montato prima della rotta e copriva anche `/desktop/session`. Restavano
due difetti veri: il confronto `!==` e il fatto che una credenziale vuota combaciava con
`undefined !== ''` falso, quindi chi mandava l'header vuoto su un worker avviato senza credenziale
passava. Ora la credenziale vuota è rifiutata, il confronto è a tempo costante, e sei casi provano
che senza header o con header errato non esce alcun token.

**Finding K-8 (medio, desktop, chiuso il 12/12).** `x-vdo-desktop` con `!==` non constant-time.
Stesso tema di C-1, stessa chiusura.

### 8.2 `commandCenterApi.ts` — credential

`randomBytes(32)` per avvio, `AUTCIR_ENCRYPTION_KEY` rimosso dall'env del worker. **Buono:** la
credential non vive in env.

### 8.3 `workspaceTools.ts` — exec

exec di `gh`/`docker` (docker start/stop container) dietro lo stesso header `x-vdo-desktop`. Con il
guard a tempo costante e la credenziale vuota rifiutata, per arrivarci serve la credenziale di
quell'avvio. **Peggio di quanto
sembra:** la superficie è "controlla i container Docker" = quasi root (docker.sock).

### 8.4 `server/security.ts` — SessionManager

scrypt v2, `timingSafeEqual` (buono), token 32 byte hex, hash SHA-256. **Punto buono.**

### 8.5 Token storage

`command-center/apiClient.ts:96`: "Session Bearer token is held strictly in memory (never written
to localStorage/sessionStorage)". **Punto buono.** SECURITY.md dichiara la limitazione web
(sessionStorage) e la fix pianificata (`docs/decisions/0003-session-transport.md`: HttpOnly cookie
+ CSRF).

### 8.6 `command-center.json` + `.key`

`command-center.json` (614 KB, 600) con chiavi workflows/teams/users/projects/agents/runs/
approvals/...; il file `.key` 64 byte (600). La directory dello stato è 700. La chiave
cripta il JSON. **Punto buono.**

### 8.7 Processi kepler in vita

il binario installato dell'app (pid `[omesso]`, `--user-data-dir=[percorso omesso]`).
Nessun `kepler-api` o `commandCenterWorker` come processo separato: il worker è un worker thread
dentro l'Electron main. **Buono:** meno superfici.

## 9. Dipendenze

- `pnpm audit` desktop (node 26.14.0): **1 high**, `ws` Memory exhaustion DoS (`>=8.0.0 <8.23.0`,
  patched `>=8.23.0`, GHSA-37g9-w4hg-h9qr, path `.>@google/genai>ws`).
- `npm audit` senza lockfile → ENOLOCK.
- **`cargo audit` non installato** sul workspace Rust.

**Finding DEP-1 (medio).** `ws` high (DoS, transito via `@google/genai`). Fix: bump
`@google/genai` o override `ws>=8.23.0` nel lockfile desktop.
**Finding DEP-2 (medio).** `cargo audit` mai girato sul workspace: nessuna prova che le dipendenze
Rust siano pulite. Installare `cargo-audit` e girarlo (serve una chiave OpenVidia o il registry).

## 10. Riepilogo finding per severità

### Alto
- **S-1 / DB-1 (chiuso il 12/12)** — `0.0.0.0:5432` sul container del DB, password di una parola. Ora `127.0.0.1:5432` con password ruotata in cassaforte.
- **K-1** — nessun firewall vivo: `nftables.service` disabled, `/etc/nftables.conf` non applicato, `ip_forward=1`, 28 porte `0.0.0.0`. `enable --now nftables`.
- **S-3 (mitigato il 12/12)** — AnyDesk root su `0.0.0.0:7070`. Ora la porta accetta solo da loopback e tailnet, il resto è scartato e contato.
- **D-1** — `docker.sock` root:docker, l'utente di lavoro nel gruppo → root via socket. Trattare come secret.
- **K-7 desktop (chiuso il 12/12)** — il guard copriva già `desktop/session`, ma accettava una credenziale vuota e confrontava con `!==`. Ora no.

### Medio
- **S-2** — `4180` su `*` (un altro progetto sul PC).
- **K-2** — `kptr_restrict=0`, `ip_forward=1`.
- **U-1** — fail2ban inactive (brute force SSH/AnyDesk).
- **U-2** — auditd + AppArmor inactive.
- **D-2** — password del container del DB in chiaro in `docker inspect`.
- **C-1 (chiuso il 12/12)** — `desktop_session` ora confronta con SHA-256 più XOR accumulato.
- **C-2** — `local-owner@kepler.local` senza revoca pulita (token 7 gg).
- **C-3** — nessun rate limiting su login/register.
- **C-5** — `KEPLER_HOST` default `0.0.0.0`.
- **C-6** — Dockerfile control plane e nginx senza `USER` non-root.
- **R-2** — `sanitize_secrets=false` default: i secret passano all'agent.
- **K-8 desktop (chiuso il 12/12)** — `x-vdo-desktop` ora passa da `timingSafeStringEqual`.
- **DEP-1** — `ws` high (DoS).
- **DEP-2** — `cargo audit` mai girato.

### Basso
- **S-4** — Tailscale su 5 interfacce + cups + openvidia (accettabili).
- **U-3** — `/etc/sudoers.d/` non leggibile senza root, da verificare.
- **DB-2** — `pg_hba` trust su localhost/replication.
- **DB-3** — un solo ruolo superuser per kepler.
- **C-4** — CORS default `http://localhost:3000`.
- **R-1** — `reject_symlink_escape` no-op (la difesa vive nel layer worktree).
- **R-3** — agent-discovery probe di binari in PATH.
- **DEP** — `npm audit` senza lockfile.

## 11. Cosa è già buono (non toccarlo)

- SUID ~24 standard, nessuno anomalo; nessun world-writable in /etc.
- Sysctl: rp_filter, accept_redirects, randomize_va_space, dmesg_restrict, yama, unprivileged_bpf.
- `pg_hba` scram su LAN (non trust) per entrambi i container.
- Token desktop in memoria (mai in localStorage/sessionStorage).
- `command-center.json` + `.key` 600, dir 700.
- CSP stringente in nginx + X-Frame-Options DENY + proxy same-origin.
- SQLx parametrico, guards per-tenant, typed body, un solo error shape.
- `research-engine` `env_clear()` nei benchmark.
- `commandCenterApi.ts` credential `randomBytes(32)` per avvio, non in env.
- `security.ts` scrypt v2 + timingSafeEqual.
- `kepler-hook` validate_worktree/validate_branch.
- AnyDesk TLS (`certificate required`).

## 12. Prove che richiedono root (da rifare con `sudo`)

- `nft list ruleset` — il ruleset vivo (firewall).
- `sshd -T` — la config effective di sshd.
- `cat /etc/sudoers` + `ls -la /etc/sudoers.d/` — il sudoers completo.
- `sudo ss -tulpnH | grep 7070` — owner del listener 7070 (AnyDesk).
- `sudo -l` completo — tutte le regole NOPASSWD dell'utente di lavoro.

Comando unico (una password):

```bash
sudo sh -c 'nft list ruleset; sshd -T; cat /etc/sudoers; ls -la /etc/sudoers.d/; ss -tulpnH | grep 7070; sudo -l'
```

## 13. Ordine di chiusura consigliato

1. **5432 → 127.0.0.1** e password nuova (S-1/DB-1). **Fatto il 12/12**: compose riscritto,
   container ricreato, password in cassaforte.
2. **Firewall** (K-1): `systemctl enable --now nftables`, prove con `nft list ruleset`.
3. **AnyDesk access control** (S-3). **Fatto il 12/12**: regola `nft` su 7070, solo loopback e
   tailnet, riapplicata a ogni avvio del servizio. Resta da provare da un host esterno.
4. **`desktop/session`** (K-7). **Fatto il 12/12**: guard a tempo costante, credenziale vuota
   rifiutata, sei casi in `commandCenterWorkerApi.test.ts`.
5. **Dockerfile USER non-root** (C-6) + `sanitize_secrets=true` (R-2).
6. **`cargo audit`** (DEP-2) + bump `ws` (DEP-1).
7. **fail2ban + auditd** (U-1/U-2).
8. Il resto (rate limit, sudoers.d, 4180) quando c'è fiato.

---

*Nota di chiusura.* Il PC è un workstation di sviluppo con Tailscale, AnyDesk, Docker e un DB kepler.
Il modello (SECURITY.md) è "operatore e rete fidata": dentro quel modello, quasi tutto è hardening.
Le quattro cose che escono dal modello sono: 5432 con password debole sulla LAN, AnyDesk root, il
firewall spento e la credenziale desktop. Il 12/12 ne sono state chiuse tre (5432, AnyDesk,
credenziale desktop); il firewall (K-1) resta aperto. Quelle quattro chiuse, il PC è in una posizione
difendibile.