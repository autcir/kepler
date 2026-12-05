# Scuola del codice: CLI e strumenti di sviluppo

Versione breve. Studio fatto il 4/12/2026 sui sorgenti veri (cloni `--depth 1` in `~/.cache/scuola-repo`, solo letti, mai eseguiti). I conteggi sono fatti con `rg` sui file dei repo. «N/10» vuol dire: N repo su 10 usano il pattern.

## 1. Come abbiamo scelto

- Manutenzione nel 2026: ultimo push e ultima release controllati con `gh api` il 4/12/2026. Tutti hanno spinto negli ultimi 50 giorni.
- Uso in produzione: strumenti che milioni di persone lanciano ogni giorno (cerca, formatta, installa, versiona, testa).
- Qualità riconosciuta: `clap` è il parser che le guide ufficiali di Rust indicano; `ripgrep`, `cargo` e `uv` sono citati come modello dai maintainer di altri progetti.
- Licenza: solo MIT, Apache-2.0, Unlicense o CC0. Gli esempi sotto sono estratti brevi (max 15 righe) con la licenza accanto.
- Nove sono Rust, uno è TypeScript (`oclif/core`). Il pattern vale solo se almeno 3 repo lo usano.

## 2. I 10 repo

| Repo | Stelle | Ultimo push | Ultima release | Licenza | Perché è scuola |
|---|---|---|---|---|---|
| `BurntSushi/ripgrep` | 70.8k | 24/11/2026 | 16.0.0 (22/11) | Unlicense o MIT | Commenti che spiegano il perché con il link al problema; pipe chiusa e codici di uscita fatti con cura. |
| `sharkdp/fd` | 45.4k | 4/12/2026 | v10.5.2 (7/11) | MIT o Apache-2.0 | Il più piccolo e leggibile: enum dei codici di uscita, argomenti con derive e doc come aiuto. |
| `sharkdp/bat` | 61.8k | 4/12/2026 | v0.27.0 (28/11) | MIT o Apache-2.0 | Test di regressione con il bug spiegato nel commento; cartelle di config con override da ambiente. |
| `clap-rs/clap` | 17.0k | 1/12/2026 | v4.6.10 (24/11) | MIT o Apache-2.0 | Il parser standard. Lint con motivo scritto, test con trycmd/snapbox, `AI_POLICY.md`. |
| `astral-sh/uv` | 93.0k | 4/12/2026 | 0.13.13 (4/12) | MIT o Apache-2.0 | Lint di `print_stdout` come errore, `Printer` unico, `AGENTS.md` con regole operative per agenti, snapshot ovunque. |
| `jj-vcs/jj` | 32.8k | 4/12/2026 | v0.48.0 (3/12) | Apache-2.0 | Tipo di errore con il codice di uscita, test a snapshot inline, `AI_POLICY.md`, `deny.toml`. |
| `rust-lang/cargo` | 15.9k | 4/12/2026 | con ogni Rust (6 settimane) | MIT o Apache-2.0 | `clippy.toml` con `disallowed-methods` e motivo; `CliError` con codice di uscita; Shell per l'output. |
| `casey/just` | 37.0k | 15/11/2026 | 1.59.0 (15/10) | CC0-1.0 | Esecutore di comandi con errori tipizzati e codice di uscita proprio; test che lanciano il binario. |
| `nextest-rs/nextest` | 3.4k | 4/12/2026 | 0.9.152 (13/11) | MIT o Apache-2.0 | Codici di uscita documentati come contratto; `AGENTS.md` lungo (320 righe) per chi scrive codice con un LLM. |
| `oclif/core` | 0.3k | 2/12/2026 | 5.1.15 (2/12) | MIT | Il framework TS dietro le CLI di Salesforce e Heroku: errore con codice di uscita, `strict` e `exactOptionalPropertyTypes`. |

## 3. I pattern

### P1. Il codice di uscita è un contratto: un tipo, un solo punto di decisione (8/10)

Usano il pattern: ripgrep, fd, uv, jj, cargo, just, nextest, oclif/core. Le funzioni sotto restituiscono un errore tipizzato con `?`. Solo `main` lo traduce in numero e in messaggio. Nessun `exit` sparso.

**Esempio**: `fd` `src/exit_codes.rs:7-13` (MIT OR Apache-2.0)
```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExitCode {
    Success,
    HasResults(bool),
    GeneralError,
    KilledBySigint,
}
```

**Esempio**: `fd` `src/exit_codes.rs:15-23` (MIT OR Apache-2.0)
```rust
impl From<ExitCode> for i32 {
    fn from(code: ExitCode) -> Self {
        match code {
            ExitCode::Success => 0,
            ExitCode::HasResults(has_results) => !has_results as Self,
            ExitCode::GeneralError => 1,
            ExitCode::KilledBySigint => 130,
        }
    }
}
```

**Esempio**: `jj` `cli/src/command_error.rs:1204-1218` (Apache-2.0)
```rust
    match cmd_err.kind {
        CommandErrorKind::User => {
            print_error(ui, "Error: ", err, hints)?;
            Ok(1)
        }
        CommandErrorKind::Config => {
            print_error(ui, "Config error: ", err, hints)?;
            writeln!(
                ui.stderr_formatter().labeled("hint"),
                "For help, see https://docs.jj-vcs.dev/latest/config/ or use `jj help -k config`."
            )?;
            Ok(1)
        }
        CommandErrorKind::Cli => {
            if let Some(err) = err.downcast_ref::<clap::Error>() {
```

**Esempio**: `nextest` `nextest-metadata/src/exit_codes.rs:4-15` (MIT OR Apache-2.0)
```rust
/// Documented exit codes for `cargo nextest` failures.
///
/// `cargo nextest` runs may fail for a variety of reasons. This structure documents the exit codes
/// that may occur in case of expected failures.
///
/// Unknown/unexpected failures will always result in exit code 1.
pub enum NextestExitCode {}

impl NextestExitCode {
    /// No errors occurred and nextest exited normally.
    pub const OK: i32 = 0;

    /// Running `cargo metadata` produced an error.
    pub const CARGO_METADATA_FAILED: i32 = 102;
```

Perché: chi scrive uno script sopra lo strumento si fida del numero. Un numero scritto e documentato non cambia per sbaglio. Nel TypeScript di `oclif/core` lo stesso: `ExitError` porta il codice dentro l'errore.

**Esempio**: `oclif-core` `src/errors/errors/exit.ts:4-9` (MIT)
```ts
export class ExitError extends CLIError implements OclifError {
  code = 'EEXIT'

  constructor(exitCode = 1) {
    super(`EEXIT: ${exitCode}`, {exit: exitCode})
  }
```

### P2. Una pipe chiusa non è un errore: si esce in silenzio (8/10)

Usano il pattern: ripgrep, fd, bat, uv, jj, just, nextest e oclif/core. Il caso è `tool | head`: chi legge chiude e la scrittura fallisce con `BrokenPipe`. Lo strumento esce con 0 (o con un codice proprio) e non scrive niente su stderr. bat ha anche un test dedicato (P5). clap fa la stessa cosa ma solo sull'uscita degli errori, quindi non lo contiamo.

**Esempio**: `ripgrep` `crates/core/main.rs:47-61` (Unlicense OR MIT)
```rust
            // Look for a broken pipe error. In this case, we generally want
            // to exit "gracefully" with a success exit code. This matches
            // existing Unix convention. We need to handle this explicitly
            // since the Rust runtime doesn't ask for PIPE signals, and thus
            // we get an I/O error instead. Traditional C Unix applications
            // quit by getting a PIPE signal that they don't handle, and thus
            // the unhandled signal causes the process to unceremoniously
            // terminate.
            for cause in err.chain() {
                if let Some(ioerr) = cause.downcast_ref::<std::io::Error>() {
                    if ioerr.kind() == std::io::ErrorKind::BrokenPipe {
                        return ExitCode::from(0);
                    }
                }
            }
```

### P3. L'output passa da un solo oggetto, e un lint vieta `println!` nudo (5/10)

Usano il pattern: clap, uv, cargo (lint `print_stdout` e `print_stderr`), jj (`Ui`), ripgrep (macro `eprintln_locked!`). I dati vanno su stdout. I messaggi e gli errori vanno su stderr. Il livello (`quiet`, `verbose`, colore, barra di avanzamento) vive in un posto.

**Esempio**: `uv` `crates/uv/src/lib.rs:1-1` (MIT OR Apache-2.0)
```rust
#![deny(clippy::print_stdout, clippy::print_stderr)]
```

**Esempio**: `uv` `crates/uv-command-support/src/printer.rs:4-16` (MIT OR Apache-2.0)
```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Printer {
    /// A printer that suppresses all output.
    Silent,
    /// A printer that suppresses most output, but preserves "important" stdout.
    Quiet,
    /// A printer that prints to standard streams (e.g., stdout).
    Default,
    /// A printer that prints all output, including debug messages.
    Verbose,
    /// A printer that prints to standard streams, excluding all progress outputs
    NoProgress,
}
```

### P4. Argomenti dichiarati con `derive`; la documentazione del campo è l'aiuto (5/10)

Usano il pattern: fd, uv, jj, nextest, just. I repo che non lo usano scrivono a mano (ripgrep con un parser suo, bat e cargo con il builder di clap): il parser resta comunque dichiarativo e testato. Il commento `///` sopra il campo diventa il testo di `--help`. Niente testo di aiuto duplicato in un file a parte.

**Esempio**: `fd` `src/cli.rs:39-45` (MIT OR Apache-2.0)
```rust
pub struct Opts {
    /// Include hidden directories and files in the search results (default:
    /// hidden files and directories are skipped). Files and directories are
    /// considered to be hidden if their name starts with a `.` sign (dot).
    /// Any files or directories that are ignored due to the rules described by
    /// --no-ignore are still ignored unless otherwise specified.
    /// The flag can be overridden with --no-hidden.
```

### P5. I test stanno in `tests/`, lanciano il programma vero e confrontano l'output intero (9/9 Rust; snapshot 5/9)

Tutti e nove i repo Rust hanno una cartella `tests/` separata dal codice e provano il programma compilato dall'esterno (assert_cmd, `CARGO_BIN_EXE`, trycmd, un banco di prova proprio). Qualche suite di clap prova la libreria, non il binario. Cinque confrontano stdout, stderr e codice di uscita con uno snapshot: jj e nextest e uv con `insta`, clap con `snapbox` e `trycmd`, cargo con `snapbox`.

**Esempio**: `jj` `cli/tests/test_log_command.rs:19-32` (Apache-2.0)
```rust
fn test_log_with_empty_revision() {
    let test_env = TestEnvironment::default();
    test_env.run_jj_in(".", ["git", "init", "repo"]).success();
    let work_dir = test_env.work_dir("repo");

    let output = work_dir.run_jj(["log", "-r="]);
    insta::assert_snapshot!(output, @"
    ------- stderr -------
    error: a value is required for '--revision <REVSETS>' but none was supplied

    For more information, try '--help'.
    [EOF]
    [exit status: 2]
    ");
```

Il test di regressione dice quale bug ha rotto la prima volta:

**Esempio**: `bat` `tests/integration_tests.rs:120-126` (MIT OR Apache-2.0)
```rust
fn auxiliary_output_does_not_panic_on_closed_stdout() {
    // Auxiliary outputs used to be written via `println!`, which panics when
    // the reader of a piped stdout is already gone (e.g. `bat --config-file |
    // head -n 0`). The main output path has exited quietly on `BrokenPipe`
    // since #232; auxiliary outputs should behave the same way.
    assert_quiet_exit_when_stdout_is_closed(&mut bat_raw_command(), &["--config-file"]);
    assert_quiet_exit_when_stdout_is_closed(&mut bat_raw_command(), &["--diagnostic"]);
```

### P6. I commenti spiegano il perché e rimandano al problema (8/10)

Criterio: righe di commento (`//`, `#`, `--`, `<!--`) nei file di codice (`.rs`, `Cargo.toml`, `clippy.toml`, `.clippy.toml`, `Cross.toml`) che citano un issue o una pull request, con il link completo o con `#<numero>`. Almeno 10 in: ripgrep (234), uv (399), cargo (274), jj (102), bat (30), nextest (23), clap (19), fd (18). Il commento dice perché la scelta è strana. Non racconta cosa fa la riga sotto.

**Esempio**: `ripgrep` `crates/core/messages.rs:45-56` (Unlicense OR MIT)
```rust
            // This is a bit of an abstraction violation because we explicitly
            // lock stdout before printing to stderr. This avoids interleaving
            // lines within ripgrep because `search_parallel` uses `termcolor`,
            // which accesses the same stdout lock when writing lines.
            let stdout = std::io::stdout().lock();
            let mut stderr = std::io::stderr().lock();
            // We specifically ignore any errors here. One plausible error we
            // can get in some cases is a broken pipe error. And when that
            // occurs, we should exit gracefully. Otherwise, just abort with
            // an error code because there isn't much else we can do.
            //
            // See: https://github.com/BurntSushi/ripgrep/issues/1966
```

### P7. I lint hanno un motivo scritto, e vietano per nome le cose rischiose (5/10)

`clap`, `uv`, `cargo`, `jj` e `nextest` hanno lint di workspace in `Cargo.toml`. `clap`, `cargo` e `uv` hanno anche `disallowed-methods` e `disallowed-types` in `clippy.toml`, con `reason` e a volte `replacement`. Chi rompe la regola vede perché. Gli errori nei test sono permessi (`allow-unwrap-in-tests`, `allow-print-in-tests`).

**Esempio**: `cargo` `clippy.toml:1-6` (MIT OR Apache-2.0)
```toml
allow-print-in-tests = true
allow-dbg-in-tests = true
disallowed-methods = [
    { path = "std::env::var", reason = "use `Config::get_env` instead. See rust-lang/cargo#11588" },
    { path = "std::env::var_os", reason = "use `Config::get_env_os` instead. See rust-lang/cargo#11588" },
    { path = "std::env::vars", reason = "not recommended to use in Cargo. See rust-lang/cargo#11588" },
```

**Esempio**: `clap` `.clippy.toml:1-8` (MIT OR Apache-2.0)
```toml
allow-print-in-tests = true
allow-expect-in-tests = true
allow-unwrap-in-tests = true
allow-dbg-in-tests = true
disallowed-methods = [
    { path = "std::option::Option::map_or", reason = "prefer `map(..).unwrap_or(..)` for legibility" },
    { path = "std::option::Option::map_or_else", reason = "prefer `map(..).unwrap_or_else(..)` for legibility" },
    { path = "std::result::Result::map_or", reason = "prefer `map(..).unwrap_or(..)` for legibility" },
```

Nessuno dei dieci vieta `unwrap_used` con il lint; uv lo vieta per convenzione nel suo `AGENTS.md` («AVOID `panic!`, `unreachable!`, `.unwrap()`»). Per er0s la regola resta più severa della scuola.

### P8. La configurazione ha una cartella standard e un override da ambiente (6/10)

Usano il pattern: fd, bat, jj, uv (crate `etcetera` per XDG e Windows), ripgrep (`RIPGREP_CONFIG_PATH`), cargo (`CARGO_HOME`). Il file è facoltativo, il percorso si può forzare con una variabile, l'ordine è scritto nella documentazione.

**Esempio**: `bat` `src/bin/bat/directories.rs:7-12` (MIT OR Apache-2.0)
```rust
/// Wrapper for 'etcetera' that checks BAT_CACHE_PATH and BAT_CONFIG_DIR and falls back to the
/// Windows known folder locations on Windows & the XDG Base Directory Specification everywhere else.
pub struct BatProjectDirs {
    cache_dir: PathBuf,
    config_dir: PathBuf,
}
```

### P9. Le regole per chi scrive con un'IA stanno dentro il repo (5/10)

ripgrep, clap e jj hanno `AI_POLICY.md`. uv e nextest hanno `AGENTS.md` con regole operative: nextest 320 righe, uv 49. Sono i repo più pieni di contributi: hanno scritto le regole per il caso che gli agenti scrivano codice.

**Esempio**: `uv` `AGENTS.md:40-49` (MIT OR Apache-2.0)
```markdown
- PREFER top-level imports over local imports or fully qualified names
- AVOID shortening variable names, e.g., use `version` instead of `ver`, and `requires_python`
  instead of `rp`
- PREFER [`TypeName`] references when writing Rust doc comments
- DO NOT leak our conversation, prompt, or iteration history into code comments, pull request
  descriptions, or other maintainer-facing prose. Write for readers who have not seen our
  conversation.
- PREFER comments that explain the current behavior and rationale. Avoid past-facing wording like
  "preserve the existing behavior"; explain the actual backwards-compatibility constraint instead.
- ALWAYS check if a new or modified test needs a `#[cfg(feature = "test-...")]` gate
```

**Esempio**: `nextest` `AGENTS.md:22-27` (MIT OR Apache-2.0)
```markdown
### User experience as a primary driver

- Provide structured, helpful error messages using `miette` for rich diagnostics.
- Make progress reporting responsive and informative.
- Maintain consistency across platforms even when underlying OS capabilities differ. Use OS-native logic rather than trying to emulate Unix on Windows (or vice versa).
- Write user-facing messages in clear, present tense: "Nextest now supports..." not "Nextest now supported..."
```

### P10. Il segnale Ctrl+C finisce con 130 e senza pasticci (6/10)

fd, uv, jj, cargo, just e nextest gestiscono SIGINT in modo esplicito. fd, in `src/exit_codes.rs`, ripristina il comportamento di default e rilancia il segnale, così la shell vede la morte per SIGINT.

## 4. Anti-pattern: come non si scrive

Gli esempi sotto sono scritti da noi. Non vengono da un repo.

1. **Dati e messaggi mescolati su stdout.**
   Esempio nostro, non da un repo
   ```rust
   println!("Scanning...");        // finisce nella pipe
   println!("{}", result_json);
   ```
   Si scrive: il messaggio con `eprintln!` (o `Printer`), il dato con `writeln!(stdout, ...)`. Con `--quiet` il dato resta e il messaggio sparisce.
2. **`process::exit(1)` in mezzo alla libreria.** Si scrive: la funzione restituisce `Err(..)`, solo `main` chiama `exit` (P1). Lint di controllo: `clippy::exit`.
3. **`unwrap()` su una scrittura a stdout.** Esempio nostro, non da un repo: `writeln!(out, "{x}").unwrap();` va in panic con `tool | head`. Si scrive: `?` e gestione di `BrokenPipe` in `main` (P2).
4. **Codici di uscita inventati ogni volta** (`exit(3)`, `exit(7)` senza tabella). Si scrive: un enum o delle costanti con la doc, come `NextestExitCode`.
5. **Colore sempre acceso.** Si scrive: colore solo se stdout è un terminale e `NO_COLOR` non c'è, con `--color=auto|always|never`.
6. **Percorso di config fisso** (`~/.mytool`). Si scrive: cartella standard della piattaforma più una variabile di ambiente per forzarla (P8).
7. **Test che controlla solo `contains("ok")`.** Si scrive: snapshot di stdout, stderr e codice di uscita (P5).
8. **Variabili di ambiente lette ovunque con `env::var`.** Si scrive: una funzione sola che legge e testa (cargo la impone con `disallowed-methods`).
9. **Commento di narrazione** (`// Step 1: parse args`, `// now we print`). Si scrive: il perché e il link al problema (P6).
10. **Errore che dice solo «failed».** Si scrive: cosa è fallito, su quale input, e un suggerimento (`hint:`) come fa jj.

## 5. Controlli automatici proposti

Nessuno richiede un programma nuovo. Dove serve uno strumento che non c'è, è scritto «proposta, serve via libera».

| Codice | Cosa misura | Strumento | Soglia | Dove gira |
|---|---|---|---|---|
| CL-01 | Nessun `println!` / `eprintln!` / `dbg!` fuori dal modulo di output | clippy `print_stdout`, `print_stderr`, `dbg_macro` in `[workspace.lints.clippy]` | 0 avvisi (`-D warnings`) | gate Rust |
| CL-02 | Nessun `process::exit` e nessun `env::var` fuori da `main` e dal modulo config | clippy `exit` + `disallowed-methods` con `reason` in `clippy.toml` | 0 avvisi | gate Rust |
| CL-03 | Pipe chiusa: `tool <comando> \| head -n 0` esce con 0 e stderr vuoto | test di integrazione (stile `assert_quiet_exit_when_stdout_is_closed` di bat) | 1 test per comando che stampa | cargo test |
| CL-04 | Ogni codice di uscita è nell'enum e nella doc | test che confronta l'enum con la tabella in `docs/` | 100% | cargo test |
| CL-05 | `NO_COLOR=1` non produce sequenze `\x1b[` | test di integrazione | 0 occorrenze | cargo test |
| CL-06 | `--help` di ogni comando è uno snapshot e ogni flag ha una riga di aiuto | test a snapshot (insta se già nel progetto) | 0 flag senza aiuto | cargo test |
| CL-07 | Il repo ha `CONTRIBUTING.md`, `CHANGELOG.md` e `AGENTS.md` con i comandi di prova | script `grep`/`test -f` nel gate | presenti | gate |
| CL-08 | I commenti non narrano passi (`// Step`, `// now`) né nominano la conversazione | `rg` con elenco di frasi vietate (come la regola di uv) | 0 | pre-commit |
| CL-09 | TypeScript: niente `console.log` / `process.exit` fuori dal modulo di output | eslint `no-console`, `n/no-process-exit` (proposta: serve la configurazione eslint nel progetto e il via libera se manca) | 0 | gate TS |
| CL-10 | `deny.toml` presente e `cargo deny check` pulito (clap, jj, cargo lo hanno) | `cargo-deny` (proposta, serve via libera se non installato) | 0 errori | CI |

Per er0s questa lista non è stata applicata in sola lettura: la richiesta riguardava solo Rust e TypeScript.
