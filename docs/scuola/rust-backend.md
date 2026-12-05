# Scuola del codice: Rust backend

Dieci repo Rust letti riga per riga il 4/12/2026. Da loro vengono le regole che un agente segue quando scrive Rust in Kepler e in er0s. Le regole operative in inglese stanno in `skills/scuola-rust-backend/SKILL.md`. Gli esempi qui sotto sono copiati senza modifiche da repo con licenza permissiva e li controlla `scripts/scuola/verifica-esempi.py`.

## 1. Come abbiamo scelto

- Manutenzione: ultimo push nel 2026, meglio se a dicembre, e una release recente.
- Uso in produzione: server, runtime o strumenti che girano davvero in azienda.
- Qualità riconosciuta: il codice è la scuola degli altri (librerie base dell'ecosistema, strumenti ufficiali di rust-lang) e almeno tre repo hanno regole di stile scritte nel repo.
- Licenza: solo MIT, Apache-2.0 o Unlicense, così gli esempi si possono citare. Esclusi AGPL, MPL e licenze miste (Meilisearch, ParadeDB, Helix).
- Diversità: tre librerie async (tokio, hyper, tracing), un framework web (axum), un driver di database (sqlx), un server vero (qdrant), due strumenti da riga di comando (ripgrep, uv), due progetti enormi di rust-lang (rust-analyzer, cargo).

Fuori dai dieci per un motivo: `serde` (ottimo ma quasi tutta macro e trait, poco da insegnare a un backend), `neon` (ultimo push ad agosto 2026), `tower` (ultimo push a giugno 2026), `meilisearch` e `rustls` (licenza non standard nel campo API).

## 2. I dieci repo

I numeri sono presi con `gh api` il 4/12/2026. «Produzione» dice perché è codice che gira davvero.

| Repo | Stelle | Ultimo push | Licenza | Produzione | Perché è scuola |
|---|---|---|---|---|---|
| `tokio-rs/tokio` | 33.9k | 4/12 | MIT | Runtime di quasi ogni backend Rust, release 1.54.1 (21/10) | Primitive async con documentazione di contratto (`# Panics`, cancel safety) e `unsafe` sempre commentato |
| `tokio-rs/axum` | 28.2k | 3/12 | MIT | Framework web più diffuso, 0.8.9 (14/4) | `unsafe_code = "forbid"`, 45 voci di lint scelte una per una, moduli privati con re-export curati |
| `hyperium/hyper` | 16.5k | 2/12 | MIT | HTTP sotto reqwest e axum, 1.13.0 (23/11) | Lint `restriction` accesi e ogni eccezione scritta con il perché |
| `transact-rs/sqlx` (ex launchbadge) | 17.9k | 4/12 | Apache-2.0 o MIT | Driver database async con pool, in produzione ovunque | Pool con valori di partenza commentati, `clippy.toml` con regole di progetto |
| `tokio-rs/tracing` | 7.1k | 12/11 | MIT | Standard di log e span in Rust | Workspace di 18 crate, test di compilazione, doc fitta |
| `BurntSushi/ripgrep` | 70.8k | 24/11 | Unlicense o MIT | Dentro VS Code, release 16.0.0 (22/11) | Funzioni corte, `let else`, doc al 100% sugli elementi pubblici |
| `rust-lang/rust-analyzer` | 17.0k | 4/12 | Apache-2.0 o MIT | Server LSP ufficiale, release settimanale | Guida di stile scritta (`docs/book/src/contributing/style.md`) e `AGENTS.md` |
| `rust-lang/cargo` | 15.9k | 4/12 | Apache-2.0 o MIT | Ufficiale, lo usa ogni progetto Rust | Errori con contesto (`with_context`), `clippy.toml` con motivi, test snapshot |
| `astral-sh/uv` | 93.0k | 4/12 | Apache-2.0 o MIT | Gestore pacchetti Python, release 0.13.13 (4/12) | circa 90 crate piccoli, enum di errori con `thiserror`, `AGENTS.md` scritto per gli agenti |
| `qdrant/qdrant` | 35.9k | 4/12 | Apache-2.0 | Database vettoriale in produzione, release 1.20.3 (1/12) | Server vero: REST e gRPC, cancellazione dei task, regole ast-grep in CI, `CLAUDE.md` |

Nota onesta sul metodo: le misure sono fatte con `grep` e piccoli script Python sul codice di produzione (si taglia ogni file al primo `#[cfg(test)]` e si saltano `tests/`, `benches/`, `examples/`, `target/`, `generated/` e i file chiamati `tests.rs`). Sono stime buone per confrontare, non numeri da citare a terzi. Il conteggio «N/10» dice in quanti dei dieci repo si trova il pattern.

## 3. I pattern

### P1. I lint stanno in un posto solo, nel workspace (9/10)

Regola: la lista dei lint sta in `[workspace.lints]` e ogni crate scrive `[lints] workspace = true`. Si accende il lint, non si fa la caccia al file.

Chi lo fa: tokio, axum, sqlx, tracing, rust-analyzer, cargo, uv, qdrant, hyper (nel suo unico crate). Non lo fa ripgrep.

**Esempio**: `axum` `Cargo.toml:8-14` (MIT)

```toml
[workspace.lints.rust]
unsafe_code = "forbid"
rust_2018_idioms = { level = "warn", priority = -1 }
missing_debug_implementations = "warn"
missing_docs = "warn"
unreachable_pub = "warn"
```

Perché: un crate nuovo eredita le regole senza copiarle. Chi vuole fare di meglio lo vede subito in un solo file.

### P2. Ogni eccezione a un lint ha il suo motivo scritto (7/10)

Regola: quando si spegne un lint o si vieta una funzione si scrive il perché sulla stessa riga. In `clippy.toml` si usa `disallowed-methods` e `disallowed-types` con `reason` o `replacement` per imporre le regole del progetto.

Chi lo fa: axum, sqlx, rust-analyzer, cargo, uv, qdrant (6, con `disallowed-*` in `clippy.toml`) più hyper (motivo scritto dopo ogni `allow`).

**Esempio**: `cargo` `clippy.toml:3-7` (Apache-2.0 o MIT)

```toml
disallowed-methods = [
    { path = "std::env::var", reason = "use `Config::get_env` instead. See rust-lang/cargo#11588" },
    { path = "std::env::var_os", reason = "use `Config::get_env_os` instead. See rust-lang/cargo#11588" },
    { path = "std::env::vars", reason = "not recommended to use in Cargo. See rust-lang/cargo#11588" },
    { path = "std::env::vars_os", reason = "not recommended to use in Cargo. See rust-lang/cargo#11588" },
```

**Esempio**: `hyper` `Cargo.toml:143-147` (MIT)

```toml
cognitive_complexity = "allow" # is this ever useful?
decimal_literal_representation = "allow" # arguably more human-readable
default_numeric_fallback = "allow" # too many false positives
expect_used = "allow" # expect is self-documenting
error_impl_error = "allow" # mod::Error is a fine name
```

Perché: il lint diventa una regola di casa che il compilatore fa rispettare. L'eccezione senza motivo non si può rivedere, e tra un anno nessuno sa perché c'è.

### P3. Si preferisce `#[expect]` a `#[allow]` (4/10)

Regola: se un lint va spento si usa `#[expect(...)]`, che diventa un errore quando l'eccezione non serve più.

Chi lo fa in modo rilevante: uv (178 `expect` contro 87 `allow`), qdrant (203 contro un migliaio, quasi tutti in codice generato), rust-analyzer (76), cargo (34). Due repo lo scrivono come regola: l'`AGENTS.md` di uv e una regola ast-grep di qdrant che dà errore su `allow(dead_code)`.

**Esempio**: `uv` `AGENTS.md:29-30` (Apache-2.0 o MIT)

```text
- ALWAYS write `SAFETY` comments following our usual style when writing `unsafe` code
- PREFER `#[expect()]` over `[allow()]` if clippy must be disabled
```

**Esempio**: `qdrant` `tools/ast-grep/rules/no-allow-dead-code.yml:1-9` (Apache-2.0)

```yaml
id: no-allow-dead-code
language: rust
severity: error
message: "`allow(dead_code)` instead of `expect(dead_code)`"
ignores:
  - lib/api/src/grpc/**
  - lib/edge/publish/**
  - lib/uio-grpc-client/src/generated/**
rule:
```

Perché: gli `allow` vecchi non marciscono. Il compilatore ti avvisa quando l'eccezione non serve più.

### P4. La superficie pubblica è piccola: moduli privati, re-export scelti (10/10 sul `pub(crate)`, 7/10 sui sigilli)

Regola: tutto è privato di partenza. Si espone con `pub use` solo il tipo che serve a chi chiama, e il resto sta in `pub(crate)`. Dove c'è un trait che nessuno deve implementare fuori, si usa un modulo `sealed` o `private`.

Chi lo fa: `pub(crate)` in tutti e 10 (da 106 usi in axum a 2425 in rust-analyzer, contati nel codice di produzione). Moduli o trait sigillati in 7 (tokio, axum, hyper, tracing, rust-analyzer, uv, qdrant); cargo non ne ha. Il lint `unreachable_pub` è acceso in 6 (tokio, axum, hyper, tracing, rust-analyzer, uv).

**Esempio**: `hyper` `src/lib.rs:125-141` (MIT)

```rust
pub use crate::error::{Error, Result};
#[macro_use]
mod cfg;
#[macro_use]
mod trace;
pub mod body;
mod common;
mod error;
pub mod ext;
#[cfg(test)]
mod mock;
pub mod rt;
pub mod service;
pub mod upgrade;
```

Perché: quello che non è pubblico si può cambiare senza rompere nessuno. Il numero di cose pubbliche è anche il numero di promesse che il crate fa.

### P5. L'errore pubblico è opaco: un tipo solo con il `kind` privato (6/10)

Regola: la libreria espone `pub struct Error` con i campi privati. Il dettaglio sta in un `Kind` interno che si può cambiare. Chi chiama usa metodi come `is_timeout()`.

Chi lo fa: tokio, axum, hyper, ripgrep, rust-analyzer, uv (almeno un `pub struct Error` con campi privati nel cuore della libreria). Non lo fanno sqlx e qdrant, che espongono l'enum, tracing, che non ha un errore centrale, e cargo, che usa `anyhow` e un `CliError` con i campi pubblici.

**Esempio**: `hyper` `src/error.rs:31-38` (MIT)

```rust
pub struct Error {
    inner: Box<ErrorImpl>,
}

struct ErrorImpl {
    kind: Kind,
    cause: Option<Cause>,
}
```

Perché: cambiare il messaggio o aggiungere una variante non è un cambio di versione maggiore. Per un backend interno basta l'enum, ma i campi restano privati.

### P6. Errori tipizzati, con il contesto nel messaggio e la causa nella catena (10/10)

Regola: ogni confine ha un enum di errori con nome (`thiserror` o `impl Error` a mano). Il messaggio dice cosa si stava facendo e su quale oggetto. La causa vera sta in `#[source]`, non incollata nel testo. Dove la libreria finisce e comincia il programma (`main`, comandi, test) si usa `anyhow` con `.context()` o `.with_context()` e si scrive «failed to <verbo> `<percorso>`».

Chi lo fa: tutti hanno tipi di errore con nome (derive `thiserror` in sqlx, tracing, cargo, uv, qdrant, `impl Error` a mano in tokio, axum, hyper, ripgrep, rust-analyzer). `anyhow` con contesto nei programmi: ripgrep, rust-analyzer, cargo, uv, sqlx (la CLI), qdrant (6/10).

**Esempio**: `uv` `crates/uv-cache/src/lib.rs:37-47` (Apache-2.0 o MIT)

```rust
#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error(transparent)]
    Io(#[from] io::Error),
    #[error("Failed to initialize cache at `{}`", _0.user_display())]
    Init(PathBuf, #[source] io::Error),
    #[error("Could not make the path absolute")]
    Absolute(#[source] io::Error),
    #[error("Could not acquire lock")]
    Acquire(#[from] LockedFileError),
}
```

**Esempio**: `cargo` `crates/cargo-util/src/paths.rs:151-155` (Apache-2.0 o MIT)

```rust
pub fn metadata<P: AsRef<Path>>(path: P) -> Result<Metadata> {
    let path = path.as_ref();
    std::fs::metadata(path)
        .with_context(|| format!("failed to load metadata for path `{}`", path.display()))
}
```

Stessa idea con un lint: in qdrant `clippy.toml` vieta `std::fs::File::open` e chiede `fs_err`, che mette il percorso in ogni errore di file. Lo fanno anche cargo (wrapper `paths`) e uv (51 manifest usano `fs-err`).

Perché: un log che dice solo «No such file or directory» costa un'ora. Con il percorso costa un minuto.

### P7. `unwrap` e `panic`: nessun lint li vieta (0/10), due repo scrivono la regola (2/10)

Qui conviene essere onesti. Nessuno dei dieci accende `clippy::unwrap_used`. Hyper scrive `expect_used = "allow" # expect is self-documenting`. Ne usa poco comunque: da 0,1 a 6,7 `unwrap()` ogni 1000 righe, sotto l'1% delle righe, e la differenza la fa il messaggio.

Criterio: file `.rs` fuori da `tests/`, `benches/`, `examples/`, `target/` e `generated/`, senza i file chiamati `tests.rs`, tagliati al primo `#[cfg(test)]`; occorrenze di `.unwrap()` e `.expect(` ogni 1000 righe rimaste.

| Repo | `unwrap()` ogni 1000 righe | `expect(` ogni 1000 righe |
|---|---|---|
| hyper | 0.1 | 3.1 |
| uv | 1.5 | 1.3 |
| tracing | 2.1 | 1.4 |
| qdrant | 2.6 | 0.8 |
| sqlx | 2.8 | 1.8 |
| ripgrep | 3.0 | 0.3 |
| axum | 3.1 | 0.5 |
| rust-analyzer | 3.4 | 1.0 |
| cargo | 5.3 | 1.6 |
| tokio | 6.7 | 1.2 |

Dove ci sono, i casi sono questi: un `Mutex` avvelenato (`.lock().unwrap()`, 33 righe in tokio, 11 in qdrant), un invariante che il tipo non dice, un punto raggiunto solo con un bug. Due repo scrivono la regola nero su bianco: uv (niente `unwrap` né `panic`) e rust-analyzer (un errore dell'utente non fa andare in panico il server).

**Esempio**: `uv` `AGENTS.md:22-25` (Apache-2.0 o MIT)

```text
- AVOID using `panic!`, `unreachable!`, `.unwrap()`, unsafe code, and clippy rule ignores
- PREFER patterns like `if let` to handle fallibility
- PREFER exhaustive `match` expressions without wildcard (`_`) arms over `matches!`, so new enum
  variants require explicit handling
```

**Esempio**: `rust-analyzer` `AGENTS.md:36-37` (Apache-2.0 o MIT)

```text
- User-provided Rust code, malformed syntax, broken builds, and proc-macro failures must not cause ordinary IDE features to panic.
- Assert invariants liberally. For impossible conditions from which the server can recover, prefer `stdx::never!` or `stdx::always!` and return a safe fallback instead of panicking.
```

Per noi la regola resta più stretta: niente `unwrap`, `expect` né `panic` in produzione (è già in `AGENTS.md` di er0s). Il lint che la fa rispettare non esiste nei dieci repo, lo aggiungiamo noi (RB-03).

### P8. Funzioni corte, ritorno anticipato, pochi parametri (10/10)

Regola: la funzione tipica sta in una schermata. Le condizioni di uscita vengono prima (`let ... else`, `return`), il caso normale sta in fondo senza rientri. Dai tre parametri in su si pensa a un tipo.

Numeri sul codice di produzione (stima): la mediana della lunghezza di una funzione va da 5 righe (tokio, sqlx, tracing) a 8 (rust-analyzer, cargo, uv, qdrant). Dall'89% al 98% delle funzioni ha al massimo 3 parametri (`self` compreso). Le funzioni sopra 60 righe sono l'1,3% in tokio e lo 0,7% in tracing, il 7,4% in rust-analyzer, il 7,5% in uv e il 7,6% in cargo. `let ... else` e ritorno anticipato: tokio 20, axum 22, hyper 5, sqlx 25, ripgrep 67, rust-analyzer 757, cargo 226, uv 679, qdrant 809 (tracing ha altro stile).

La regola scritta più chiara è nella guida di stile di rust-analyzer: «Do use early returns», «push control flow to the caller», e per i parametri «Avoid creating functions with many optional or boolean parameters. Introduce a `Config` struct instead». Anche tracing alza la soglia di Clippy a 8 argomenti (`too-many-arguments-threshold = 8` in `clippy.toml`), e uv spegne `too_many_arguments` per tutto il workspace e qdrant lo spegne a mano 162 volte: lì il limite non c'è, e infatti uv, qdrant e cargo hanno più funzioni con 6 o più parametri (3,9%, 3,3% e 3,2%; gli altri stanno sotto l'1,7%).

**Esempio**: `ripgrep` `crates/ignore/src/gitignore.rs:749-761` (Unlicense o MIT)

```rust
fn expand_tilde(path: &str) -> String {
    let Some(rest) = path.strip_prefix('~') else {
        return path.to_string();
    };
    if !rest.is_empty() && !rest.starts_with(std::path::is_separator) {
        return path.to_string();
    }
    let home = match home_dir() {
        None => return path.to_string(),
        Some(home) => home.to_string_lossy().into_owned(),
    };
    format!("{home}{rest}")
}
```

Perché: una funzione che entra in una schermata si legge e si prova da sola. I giganti esistono (uv ha un `run` da 2072 righe, cargo un `to_real_manifest` da 622) ma sono i punti che i maintainer stessi chiamano debito, non lo stile.

### P9. Ogni attesa ha un limite e il limite ha un valore di partenza spiegato (8/10)

Regola: chi apre connessioni, attende un pool o chiama la rete usa un `timeout`. Il valore di partenza è scritto nel codice con il motivo. Le code sono limitate e la misura sta nella configurazione (`update_queue_size` in qdrant), non dentro la funzione.

Chi lo fa (almeno 10 usi di `timeout` nel codice di produzione): tokio, axum, hyper, sqlx, rust-analyzer, cargo, uv, qdrant. Non ripgrep (non fa rete) e tracing (pochi usi).

**Esempio**: `sqlx` `sqlx-core/src/pool/options.rs:150-162` (Apache-2.0 o MIT)

```rust
// A production application will want to set a higher limit than this.
max_connections: 10,
min_connections: 0,
// Logging all acquires is opt-in
acquire_time_level: LevelFilter::Off,
// Default to warning, because an acquire timeout will be an error
acquire_slow_level: LevelFilter::Warn,
// Fast enough to catch problems (e.g. a full pool); slow enough
// to not flag typical time to add a new connection to a pool.
acquire_slow_threshold: Duration::from_secs(2),
acquire_timeout: Duration::from_secs(30),
idle_timeout: Some(Duration::from_secs(10 * 60)),
max_lifetime: Some(Duration::from_secs(30 * 60)),
```

**Esempio**: `qdrant` `lib/collection/src/update_handler.rs:194-197` (Apache-2.0)

```rust
let (tx, rx) = mpsc::channel(self.shared_storage_config.update_queue_size);
// Optimization notifier is triggered when a new optimization is finished
let (optimization_finished_sender, optimization_finished_receiver) = watch::channel(());
```

Perché: un pool senza limite o una chiamata senza timeout sono la causa più comune di un server fermo. Un valore sbagliato ma scritto si discute, uno nascosto no.

### P10. Il lavoro asincrono si può fermare, e lo dice (4/10 con un token, 5/10 con la cancel safety scritta)

Regola: un task che dura si avvia con un `CancellationToken` o con una chiusura ordinata (`with_graceful_shutdown`). Il lavoro bloccante o pesante va in `spawn_blocking`. Nella documentazione di una funzione async si scrive se è sicura da annullare («cancel safety»). Il lock non si tiene attraverso un `.await`.

Chi lo fa: un `CancellationToken` in tokio (`tokio-util`, 97 righe nel codice di produzione), axum (`tower-serve`, 2) e qdrant (39); una cancellazione cooperativa in rust-analyzer (la `Cancelled` di salsa, 28 righe); chiusura ordinata con `with_graceful_shutdown` in axum (6, l'unico dei dieci). `spawn_blocking` per il lavoro bloccante: tokio (186), qdrant (73), uv (34), sqlx (21). La cancel safety è scritta nella documentazione in tokio (249 righe), qdrant (260), sqlx (7), hyper (4) e axum (2). Il lint `await_holding_lock` è acceso in axum, e qdrant vieta in `clippy.toml` tipi precisi tenuti sopra un `.await`.

**Esempio**: `qdrant` `lib/collection/src/common/stoppable_task_async.rs:9-15` (Apache-2.0)

```rust
#[must_use = "dropping this handle detaches the task"]
pub struct CancellableAsyncTaskHandle<T: Clone> {
    pub join_handle: JoinHandle<T>,
    result_holder: Arc<Mutex<Option<T>>>,
    cancelled: CancellationToken,
    finished: Arc<AtomicBool>,
}
```

Perché: un backend che non si ferma bene perde richieste a ogni rilascio. Un task senza token è un task che non si può spegnere nei test.

### P11. Le parti opzionali stanno dietro a feature flag (7/10)

Regola: ogni dipendenza o funzione che non serve a tutti ha la sua feature. `default` è piccolo o vuoto, e c'è una feature `full` per chi vuole tutto. Le feature interne si chiamano con `__` o si dichiarano instabili.

Chi lo fa (almeno 10 feature nel Cargo.toml del crate principale): tokio (17), axum (16), hyper (11), sqlx (48), tracing (18), uv (21), qdrant (16). `default = []`: tokio, hyper, qdrant. `full`: tokio e hyper.

**Esempio**: `hyper` `Cargo.toml:71-81` (MIT)

```toml
[features]
# Nothing by default
default = []
# Easily turn it all on
full = [
    "client",
    "http1",
    "http2",
    "server",
]
```

Perché: compilazione più breve e meno superficie di attacco. Chi usa il crate paga solo per quello che accende.

### P12. I test: unitari nel file, di integrazione in `tests/`, nome = comportamento (10/10)

Regola: i test piccoli stanno in `#[cfg(test)] mod tests` nello stesso file del codice. Quelli che usano l'API pubblica o un servizio stanno in `tests/`. Il nome dice cosa succede, non cosa si chiama la funzione: `escapes_double_quotes`, `supports_multiple_values`. Un test che mostra un attacco usa la stringa dell'attacco.

Chi lo fa: tutti hanno `#[cfg(test)]` e almeno una cartella `tests/` (da 1 in hyper a 24 in qdrant). La mediana di un test va da 12 righe (sqlx, rust-analyzer) a 23 (qdrant); uv è a 33 e ha il 15,9% dei test sopra 80 righe, gli altri tra lo 0,2% e il 6,2%.

**Esempio**: `axum` `axum-extra/src/response/content_disposition.rs:31-42` (MIT)

```rust
#[test]
fn no_special_characters() {
    assert_eq!(EscapedQuotedString("report.pdf").to_string(), "report.pdf");
}
#[test]
fn escapes_double_quotes() {
    assert_eq!(
        EscapedQuotedString("evil\"; filename*=UTF-8''pwned.txt; x=\"").to_string(),
        "evil\\\"; filename*=UTF-8''pwned.txt; x=\\\"",
    );
}
```

Perché: il nome del test è la prima riga del bug report. Un test lungo 400 righe non dice dove si è rotto.

### P13. Test a istantanea, di proprietà e di compilazione dove servono (snapshot 3/10, proprietà 5/10, compilazione 4/10)

Regola: l'output di un comando o di un parser si confronta con un'istantanea (`insta`, `expect-test`, `snapbox`) invece di tante `assert`. Le proprietà sui dati si provano con `proptest` o `quickcheck`. Gli errori di compilazione attesi (macro, tipi) con `trybuild`.

Chi lo fa: istantanee in uv (`insta` in 33 manifest), rust-analyzer (`expect-test` in 21) e cargo (`snapbox` in 8). Proprietà in tokio, axum, rust-analyzer, cargo, qdrant. `trybuild` in tokio, axum, sqlx, tracing. `nextest` configurato in tracing, rust-analyzer, uv, qdrant (e usato in CI da 5: tokio, tracing, rust-analyzer, uv, qdrant).

**Esempio**: `uv` `crates/uv/tests/it/version.rs:31-35` (Apache-2.0 o MIT)

```rust
uv_snapshot!(context.filters(), context.version(), @"
exit_code: 0 (success)
----- stdout -----
myproject 1.10.31
");
```

Perché: l'istantanea mostra l'output intero e un cambio si vede nel diff. L'`AGENTS.md` di uv lo dice: «PREFER `insta` snapshots following patterns in nearby tests over substring assertions».

### P14. La documentazione dice il contratto: panic, errori, sicurezza (8/10)

Regola: ogni elemento pubblico ha una riga di `///`. Dove serve ci sono le sezioni `# Panics`, `# Errors`, `# Safety`. I file hanno un `//!` che spiega a cosa servono. Si scrive in inglese, a frasi complete, con il punto.

Chi lo fa (almeno 10 sezioni `# Panics` nel codice): tokio (152), qdrant (63), rust-analyzer (23), tracing (17), sqlx (14), axum (11), uv (12), hyper (10). Elementi pubblici documentati: ripgrep 100%, tokio 96%, axum 92%, tracing 92%, hyper 88%, uv 81%, cargo 57%, sqlx 52%, qdrant 45%, rust-analyzer 17%. Le librerie partono dall'88%, i programmi stanno molto più in basso. `//!` all'inizio del file: tokio 117 file, rust-analyzer 558, qdrant 409, cargo 172. `missing_docs` acceso (`warn` o `deny`): tokio, axum, hyper, tracing, ripgrep, uv (6; in uv solo due crate su circa 90). rust-analyzer non usa il lint ma il controllo `xtask tidy` fallisce se un elemento pubblico non è documentato (7/10).

**Esempio**: `tokio` `tokio/src/time/interval.rs:86-88` (MIT)

```rust
/// # Panics
///
/// This function panics if `period` is zero.
```

La guida di rust-analyzer aggiunge due regole di forma: i commenti nel codice sono frasi vere, con la maiuscola e il punto («writing a sentence rather just "a comment" creates a more appropriate frame of mind»), e i file `.md` si scrivono una frase per riga.

Perché: un'API che dice quando va in panico non sorprende nessuno. Chi legge un modulo capisce da `//!` se è quello giusto.

### P15. Ogni `unsafe` ha il suo `// SAFETY:` (8/10)

Regola: un blocco `unsafe` ha sopra un commento che dice quale invariante lo rende valido. Il commento nomina la condizione, non ripete il codice. Una funzione `unsafe` pubblica ha la sezione `# Safety`. Chi non ne ha bisogno lo vieta: `unsafe_code = "forbid"` in axum.

Chi lo fa: tokio (169 commenti), qdrant (136), rust-analyzer (80), uv (54), sqlx (35), hyper (18), cargo (12), tracing (10). La copertura non è completa dappertutto, ma il commento si trova nei punti nuovi, e uv ne fa una regola nell'`AGENTS.md`.

**Esempio**: `hyper` `src/rt/io.rs:259-262` (MIT)

```rust
pub fn filled(&self) -> &[u8] {
    // SAFETY: We only slice the filled part of the buffer, which is always valid
    unsafe { &*(std::ptr::addr_of!(self.raw[0..self.filled]) as *const [u8]) }
}
```

Perché: l'invariante scritto è quello che si controlla alla prossima modifica.

### P16. I commenti spiegano il perché; non raccontano la storia né i passi (1/10 lo scrive, banner misurati)

Regola: un commento di codice dice la ragione, un invariante o un vincolo che il codice non mostra. Non descrive cosa fa la riga, non numera i passi, non racconta chi lo ha chiesto o cosa c'era prima. Una guida dei dieci repo lo scrive (uv); nextest, fuori dai dieci, dice lo stesso.

- nextest (`AGENTS.md`): «Don't add narrative comments in function bodies. Only add a comment if what you're doing is non-obvious or special in some way, or if something needs a deeper "why" explanation.»
- uv (`AGENTS.md:44-48`): niente storia della conversazione nei commenti, niente frasi come «preserve the existing behavior», si spiega il vincolo vero.
- qdrant (`lib/collection/src/wal_delta.rs:120`): «Lock highest and cutoff maps separately to avoid deadlocks».

**Esempio**: `qdrant` `lib/collection/src/wal_delta.rs:120-120` (Apache-2.0)

```rust
// Lock highest and cutoff maps separately to avoid deadlocks
```

Banner come `// ======` si trovano in 6 dei dieci repo (tokio 86, hyper 45, tracing 38, rust-analyzer 24, qdrant 6, cargo 7): in tokio, hyper e tracing segnano un blocco `impl`, negli altri separano sezioni di un file. Sono radi, con l'eccezione di hyper: da 0,0 a 0,8 ogni 1000 righe negli altri cinque, 2,7 in hyper (45 in 16,6k righe di produzione). I passi numerati («// 1. ...») compaiono soprattutto nei test e nelle guide in `///`.

Perché: un commento che ripete il codice invecchia e mente. Un commento sul perché è l'unico che non si ricava dal codice.

### P17. La CI controlla formato, lint, dipendenze e versione minima (10/10 sul formato)

Regola: ogni PR passa `cargo fmt --check` e `cargo clippy -- -D warnings`. Il formato si configura poco (`edition`, a volte `use_small_heuristics`).

| Controllo in CI | Repo |
|---|---|
| `cargo fmt --check` | 10/10 |
| `clippy` | 9/10 (non ripgrep) |
| `-D warnings` sui lint | 8/10 |
| versione minima del compilatore (`rust-version`, MSRV) | 7/10 (tokio, axum, hyper, tracing, rust-analyzer, cargo, uv) |
| audit o `cargo-deny` | 6/10 (tokio, axum, hyper, tracing, cargo, uv) |
| `nextest` | 5/10 (tokio, tracing, rust-analyzer, uv, qdrant) |
| controllo ortografico (`typos`, `codespell`) | 5/10 (axum, rust-analyzer, cargo, uv, qdrant) |
| `miri` | 3/10 (tokio, hyper, rust-analyzer) |
| `cargo-semver-checks` | 3/10 (tokio, hyper, cargo) |
| fuzz | 3/10 (tokio, ripgrep, rust-analyzer) |

`rustfmt.toml` esiste solo in 5 repo (ripgrep, rust-analyzer, cargo, uv, qdrant) e dice poco: `edition = "2024"`, `use_small_heuristics = "Max"`, `reorder_modules`. Qdrant è l'unico con `max_width = 79`.

**Esempio**: `qdrant` `.github/workflows/rust-lint.yml:45-52` (Apache-2.0)

```yaml
- name: Check code formatting
  run: cargo +nightly fmt --all -- --check
- name: Check cargo clippy warnings
  run: cargo clippy --workspace -- -D warnings
- name: Check cargo clippy warnings for all targets
  run: cargo clippy --workspace --all-targets -- -D warnings
- name: Check cargo clippy warnings for all targets and features
  run: cargo clippy --workspace --all-targets --all-features -- -D warnings
```

Perché: tutti i lint e i formati sono inutili se la CI non li fa rispettare a ogni PR.

### P18. Il repo spiega all'agente come lavorare, in poche righe e con comandi stretti (3/10 con file dedicato)

Regola: un `AGENTS.md` o `CLAUDE.md` nel repo elenca i comandi di verifica più stretti, le regole di codice e gli invarianti. Dice di partire dal test più piccolo.

Chi lo fa: uv (`AGENTS.md`, 49 righe), rust-analyzer (`AGENTS.md`), qdrant (`CLAUDE.md`). Ripgrep e sqlx hanno un `AI_POLICY.md`. Anche nextest ha un `AGENTS.md` di 320 righe (fuori dai dieci).

**Esempio**: `qdrant` `CLAUDE.md:42-48` (Apache-2.0)

```text
- Lint: `cargo clippy --workspace --all-targets -- -D warnings`. When editing code behind
  `#[cfg(feature = ...)]`, add that feature, e.g. `--features staging`. Avoid
  `--all-features` locally: it builds the GPU backend, which is slow to compile.
- Avoid `--release` locally: fat LTO makes it very slow to build. For benchmarks and
  profiling use `--profile perf`, which is release without LTO.
- CI also enforces ast-grep rules: `sg scan --config tools/ast-grep/sgconfig.yml`.
- Rust tests: `cargo nextest run -p <crate>` is much faster than `--workspace`.
```

Perché: un agente senza queste righe lancia `--workspace --all-features` e ferma la macchina.

## 4. Anti-pattern: come non si scrive

Tutti gli esempi di questa parte sono nostri, non vengono da un repo.

1. **Una funzione che monta tutto.** Esempio nostro, non da un repo: un router da 2000 righe con 600 `.route(...)` in una catena. Meglio un `routes()` per modulo, composto da una funzione corta, come fanno axum (`Router::merge`) e qdrant (una `config_*_api` per modulo).

   ```rust
   // Come non si scrive
   pub fn router(state: AppState) -> Router {
       Router::new()
           .route("/a", get(a)).route("/b", get(b)) /* ... 600 more ... */
   }
   // Come si scrive
   pub fn router(state: AppState) -> Router {
       Router::new().merge(billing::routes()).merge(mail::routes()).with_state(state)
   }
   ```

2. **Errori come `String`.** Esempio nostro, non da un repo.

   ```rust
   // Come non si scrive
   fn load(id: &str) -> Result<Item, String> {
       db.get(id).map_err(|e| e.to_string())
   }
   // Come si scrive
   #[derive(Debug, thiserror::Error)]
   enum LoadError {
       #[error("failed to load item `{id}`")]
       Db { id: String, #[source] source: DbError },
   }
   ```

3. **`expect` con una parola.** Esempio nostro, non da un repo.

   ```rust
   // Come non si scrive
   let reused = idle.lock().expect("idle").pop();
   // Come si scrive
   let reused = idle.lock().map_err(|_| PoolError::Poisoned)?.pop();
   ```

4. **`allow` senza motivo.** Esempio nostro, non da un repo.

   ```rust
   // Come non si scrive
   #[allow(clippy::too_many_arguments)]
   fn run(a: A, b: B, c: C, d: D, e: E, f: F, g: G, h: H) {}
   // Come si scrive
   struct RunConfig { a: A, b: B, c: C }
   fn run(config: RunConfig, d: D, e: E) {}
   ```

5. **Chiamata di rete senza limite.** Esempio nostro, non da un repo.

   ```rust
   // Come non si scrive
   let client = reqwest::Client::new();
   // Come si scrive
   let client = reqwest::Client::builder()
       .connect_timeout(Duration::from_secs(5))
       .timeout(Duration::from_secs(30))
       .build()?;
   ```

6. **Lock tenuto durante un `.await`.** Esempio nostro, non da un repo.

   ```rust
   // Come non si scrive
   let mut g = state.cache.lock().unwrap();
   g.insert(k, fetch(&k).await?);
   // Come si scrive
   let v = fetch(&k).await?;
   state.cache.lock().map_err(|_| Poisoned)?.insert(k, v);
   ```

7. **Commento che ripete il codice o racconta i passi.** Esempio nostro, non da un repo.

   ```rust
   // Come non si scrive
   // Step 1: open the file
   // Increment the counter
   count += 1;
   // Come si scrive
   // The counter is shared with the flusher, which resets it at 1000.
   count += 1;
   ```

8. **Tutto `pub`.** Esempio nostro, non da un repo.

   ```rust
   // Come non si scrive
   pub struct Pool { pub inner: Vec<Conn>, pub limit: usize }
   // Come si scrive
   pub struct Pool { inner: Vec<Conn>, limit: usize }
   impl Pool { pub fn new(limit: usize) -> Self { Self { inner: Vec::new(), limit } } }
   ```

9. **`match` con `_ =>` su un enum nostro.** Esempio nostro, non da un repo. Una variante nuova passa senza che il compilatore chieda niente. Si elencano le varianti (regola di uv).

10. **Errore di file senza percorso.** Esempio nostro, non da un repo: `std::fs::read(p)?` dice solo «No such file». Si usa `fs_err` o `.with_context(|| format!("failed to read `{}`", p.display()))`.

## 5. Controlli automatici proposti

«Disponibile» vuol dire già installato nel toolchain di er0s (`rust-toolchain.toml`, 1.99.0, con `rustfmt` e `clippy`) o in `~/.cargo/bin`: `cargo-deny`, `cargo-nextest`, `cargo-miri`, `cargo-machete`. Nessuno strumento nuovo è installato da questo lavoro. Dove serve qualcosa che non c'è, la riga dice «proposta, serve via libera».

| Codice | Cosa misura | Strumento | Soglia | Dove gira |
|---|---|---|---|---|
| RB-01 | Ogni crate ha `[lints] workspace = true` e il workspace ha almeno i lint di P1 (`unsafe_code`, `unreachable_pub`, `missing_debug_implementations`, `rust_2018_idioms`) | script `grep` su `Cargo.toml` (disponibile) | 100% dei crate nuovi | pre-commit e gate |
| RB-02 | `clippy.toml` con `disallowed-methods` e `disallowed-types` per le regole di casa: `reqwest::Client::new` senza timeout, `std::thread::sleep` in codice async, `std::process::Command::new` fuori dal wrapper, `std::fs` al posto di `fs_err` (la crate `fs_err` va approvata) | `clippy` (disponibile; `fs_err` proposta, serve via libera) | zero violazioni nuove | gate |
| RB-03 | Niente `unwrap`, `expect`, `panic!`, `todo!` in produzione: `#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used, clippy::panic))]` e `allow-unwrap-in-tests`, `allow-expect-in-tests` in `clippy.toml` | `clippy` (disponibile) | zero in produzione; le 25 attuali diventano `#[expect(..., reason = "...")]` o errori | gate |
| RB-04 | Funzioni lunghe: numero di funzioni sopra 60 righe e sopra 120 righe per crate | `clippy::too_many_lines` con `too-many-lines-threshold = 100` (disponibile) più script che conta (`scripts/scuola/` da scrivere) | il conteggio non cresce (si salva la base); nessuna funzione nuova sopra 100 | gate, a trinquetto |
| RB-05 | `Result<_, String>` e `.map_err(\|e\| e.to_string())` nel codice nuovo | `grep` (disponibile) | il conteggio non cresce; zero nei file nuovi | pre-commit |
| RB-06 | Ogni `#[allow]` ha un motivo e si preferisce `#[expect]` | `clippy::allow_attributes` e `clippy::allow_attributes_without_reason` (lint `restriction`, da provare con la versione 1.99) | zero `allow` senza `reason` nei file toccati | gate |
| RB-07 | Ogni `unsafe` ha un `// SAFETY:` | `clippy::undocumented_unsafe_blocks` (lint `restriction`) | zero | gate |
| RB-08 | Superficie pubblica: `unreachable_pub` e `missing_docs` sui crate libreria (`er0s-store`, `er0s-brain`, `er0s-agents`, ...) | `rustc` (disponibile) | `warn` ora, `deny` per file nuovi | gate |
| RB-09 | Copertura della documentazione pubblica per crate | script come `scripts/scuola/doc-pubblica.py` (da scrivere, solo lettura) | non scende; librerie almeno 80% | gate |
| RB-10 | Test lunghi: percentuale di test sopra 80 righe | script (da scrivere) | non cresce; nuovi test sotto 80 righe | gate, a trinquetto |
| RB-11 | Audit e licenze delle dipendenze con `deny.toml` (`[advisories]`, `[licenses]`, `[bans]`) | `cargo-deny` (disponibile) | zero avvisi | CI e rilascio |
| RB-12 | Ortografia dei commenti e dei documenti | `typos` o `codespell` (proposta, serve via libera) | zero | CI |
| RB-13 | Lock attraverso `.await`, `RefCell` attraverso `.await` | `clippy::await_holding_lock`, `await_holding_refcell_ref` (già `deny` in er0s) | zero | gate (già attivo) |
| RB-14 | Gli esempi di questa scuola sono ancora identici al repo | `scripts/scuola/verifica-esempi.py` | zero errori | quando si rigenera la scuola |
| RB-15 | Regole di casa che clippy non vede (per esempio «ogni route ha un test di permesso») | regole `ast-grep` come in qdrant (proposta, serve via libera) | zero | CI |

Le soglie «a trinquetto» sono un conteggio salvato nel repo: può solo scendere, e il gate fallisce se sale.

## 6. Applicazione a er0s (sola lettura)

Misurato il 4/12/2026 su `/home/autcir/Work/er0s_harness/crates/` (nessuna scrittura, niente compilazione, `runtime/crates/` escluso). Letto prima `AGENTS.md` di er0s: sono già regola niente `unwrap`/`expect`/`panic` in produzione, codice e commenti in inglese, `Pool::scoped`, `await_holding_lock`. Le differenze qui sotto non ripetono quelle regole, a meno che non siano violate.

Cosa er0s fa già meglio della scuola: zero `unwrap` in produzione (la scuola va da 0,1 a 6,7 ogni 1000 righe), `await_holding_lock` e `dbg_macro` in `deny`, test con nomi lunghi che descrivono il comportamento (stile della scuola). Il resto sono le differenze.

**Le 7 differenze più grandi**

1. **Una sola funzione monta tutto il router.** `crates/er0s-web/src/lib.rs:696` (`router_with_turnstile`) è lunga 2264 righe e contiene 683 `.route(` in un'unica catena. Nei repo di libreria la funzione più lunga è di 224 righe (tokio, ripgrep), 240 (axum) e 307 (tracing). Solo `uv` ha un caso simile (`run`, 2072 righe) e lo tratta come debito. Altre funzioni oltre 400 righe: `crates/er0s-web/src/api_public.rs:658` (`lead_create`, 441), `crates/er0s-web/src/api_connessioni.rs:860` (`login_start`, 437), `crates/er0s-store/src/avvisi.rs:356` (`alert_candidates`, 679). Controllo: RB-04.
2. **Funzioni lunghe in generale.** Il 9,7% delle funzioni di `er0s-web` e `er0s` supera 60 righe, contro 0,7% e 1,3% di tracing e tokio e 7,4%-7,6% di rust-analyzer, uv e cargo (i più alti della scuola). Mediana 15 righe (scuola 5-8). Controllo: RB-04.
3. **Errori come stringa.** 176 `Result<_, String>` e 172 `.map_err(|e| e.to_string())` o `format!` nei crate (esclusi i test). Più colpiti: `crates/er0s-mcp/src/tools.rs:49`, `:96`, `:136` (38 occorrenze nel file), `crates/er0s-mcp/src/tools/soldi.rs` (23), `crates/er0s/src/herdr_swarm.rs` (15). Nella scuola 10/10 usano tipi con nome, e uno stesso errore non perde la causa. Controllo: RB-05.
4. **Nessuna configurazione dei lint.** In er0s non ci sono `clippy.toml`, `rustfmt.toml`, né `deny.toml`. `Cargo.toml:35-43` ha 6 voci (`unsafe_op_in_unsafe_fn` e cinque di clippy). Le voci di lint nei repo della scuola sono 11 (cargo), 25 (qdrant), 32 (uv), 34 (rust-analyzer), 45 (axum) e 74 (hyper, ognuna con il motivo); sqlx ne ha solo 4 ma 2 regole `disallowed-methods` in `clippy.toml`. 6/10 hanno `disallowed-*` in `clippy.toml`. er0s ha `cargo-deny` installato ma non lo configura. Controlli: RB-01, RB-02, RB-11.
5. **`expect` che non dice niente e `allow` senza motivo.** 25 `.expect(` nel codice di produzione, contro la regola di `AGENTS.md`: `crates/er0s-store/src/lib.rs:626` (`expect("idle")`), `crates/er0s-web/src/api_business.rs:512` (`expect("paths")`), `crates/er0s-web/src/api_ext.rs:1702`, `crates/er0s-web/src/api_public.rs:144` (`expect("public ip limiter")`). Poi 56 `#[allow(` con un solo `reason` (32 sono `too_many_arguments`, per esempio `crates/er0s-agents/src/cli_model.rs:608` e `crates/er0s-brain/src/lib.rs:454`) e 5 `#[expect(`. Nella scuola uv e qdrant preferiscono `expect` e ne fanno una regola. Controlli: RB-03, RB-06.
6. **Test molto lunghi.** Il 18,3% dei test di `er0s-web` supera 80 righe (mediana 34, p90 108) e il 9,3% in `er0s-store`. Nella scuola il valore va da 0,2% (axum) a 6,2% (qdrant); solo uv arriva al 15,9%, ma con istantanee `insta` che accorciano l'attesa. Esempi: `crates/er0s-web/tests/api_oauth_skills.rs:198` (1123 righe), `crates/er0s-web/tests/stripe_connect_http.rs:131` (616), `crates/er0s-store/tests/intel_finance.rs:263` (371). Non c'è nessuna istantanea (`insta`, `expect-test`). Controllo: RB-10.
7. **Documentazione e visibilità.** Elementi pubblici documentati: 31% nel crate `er0s`, 49% in `er0s-web`, 52% in `er0s-store`, 64% in `er0s-agents` (le librerie della scuola stanno all'88-100%, cargo e qdrant, programmi, al 45-57%). Nessun `missing_docs` né `unreachable_pub` nei lint di workspace; `er0s-web` ha 945 elementi `pub` e 1387 `pub(crate)`. I file con `//!` sono una buona base (249 su 311 in `er0s-web`). Controlli: RB-08, RB-09.

**Cosa non è una differenza**: le dimensioni dei crate (qdrant `lib/segment` ha 210k righe, cargo 104k), il numero di file in `er0s-web` (210 nella radice) e i nomi di modulo in italiano (`api_posta`, `obiettivi`) violano `AGENTS.md` ma non la scuola. Sono lavoro da fare per un'altra ragione.

## 7. Cosa non è coperto

- Il materiale su Postgres e SQL, sicurezza e riga di comando sta in altri file di questa cartella.
- Non abbiamo eseguito niente dei repo scaricati. Le misure sono statiche e approssimate: il taglio al primo `#[cfg(test)]` può includere qualche file di test e saltare qualche modulo di produzione.
- `sqlx` non ha una release su GitHub (si pubblica con tag), `cargo` pubblica con il compilatore: per loro vale l'ultimo push.
