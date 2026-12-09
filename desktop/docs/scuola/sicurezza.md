# Scuola del codice: sicurezza

Questo documento insegna agli agenti a scrivere codice sicuro come lo scrivono dieci repo veri, in Rust e in TypeScript. Vale per codice che legge input non fidato, usa segreti, apre sessioni o lancia programmi. Il testo è in italiano. Gli esempi e i commenti nei blocchi di codice restano in inglese, copiati uguali dai repo. La versione corta per gli agenti è `skills/scuola-sicurezza/SKILL.md`.

Studio fatto il 4/12/2026 su cloni `--depth 1` in `~/.cache/scuola-repo/<nome>`. Nessun codice dei repo è stato eseguito. Gli esempi si controllano con `python3 -I scripts/scuola/verifica-esempi.py docs/scuola/sicurezza.md`.

## 1. Come abbiamo scelto

- Manutenzione nel 2026: ultimo push a novembre o dicembre 2026 e, dove esistono, release di agosto o più recenti (`gh api repos/<r>`).
- Uso in produzione: librerie che altri progetti importano davvero, o programmi che girano come servizio di sistema.
- Qualità riconosciuta: audit esterni nel repo, una policy di sicurezza scritta, lint e test che fanno rispettare le regole.
- Licenza: solo licenze permissive (MIT, Apache-2.0, ISC) per poter citare righe. Scartati per questo `ring` (licenza mista non standard), `vaultwarden` (AGPL), `paradedb` (AGPL).
- Linguaggi: sei repo Rust e quattro TypeScript o JavaScript. Repo ottimi ma in Go (`age`, `caddy`, `gitleaks`, `cosign`) restano fuori perché i nostri agenti non scrivono Go. `next-auth` e `kratos` sono stati sostituiti da `better-auth` e `fastify`, più attivi nel 2026.

## 2. I 10 repo

| Repo | Stelle | Ultimo push | Licenza | Perché è scuola di sicurezza |
|---|---|---|---|---|
| `rustls/rustls` | 7,9 mila | 2026-12-04 | Apache-2.0 / ISC / MIT | TLS in Rust puro, `forbid(unsafe_code)`, cartella `audit/` con la relazione di un audit esterno, `deny.toml`, fuzzing in CI. |
| `RustCrypto/utils` | 0,7 mila | 2026-12-01 | Apache-2.0 / MIT | `zeroize` e `ctutils`: i mattoni per azzerare segreti e confrontare a tempo costante. Lint su `unsafe` e `unwrap`. |
| `RustCrypto/password-hashes` | 0,9 mila | 2026-11-29 | Apache-2.0 / MIT | argon2, scrypt, sha-crypt: funzioni per password con `ct_eq`, `zeroize` e fuzz in `fuzz/`. |
| `rustsec/rustsec` | 2,0 mila | 2026-12-04 | Apache-2.0 / MIT | Il database degli avvisi di sicurezza Rust e `cargo-audit`: parsing rigoroso (`deny_unknown_fields`), azioni fissate per SHA, tutti i workflow con permessi minimi. |
| `EmbarkStudios/cargo-deny` | 2,5 mila | 2026-12-03 (release 0.22.3) | Apache-2.0 / MIT | Controlla licenze, avvisi e dipendenze vietate; il suo `deny.toml` e i suoi lint (`-Dunsafe_code`) sono un modello. |
| `trifectatechfoundation/sudo-rs` | 4,5 mila | 2026-12-03 | Apache-2.0 / MIT | `sudo` riscritto in Rust, in Ubuntu 25.10 e 26.04. Due audit (2023 e 2025), `SAFETY` su ogni `unsafe`, filtro dell'ambiente a lista ammessa, azioni fissate per SHA. |
| `panva/jose` | 7,9 mila | 2026-12-04 (release v6.2.19) | MIT | JWT, JWS, JWE: lista di algoritmi, limiti anti abuso, errori uniformi, controllo a tempo costante. |
| `helmetjs/helmet` | 10,7 mila | 2026-12-02 | MIT | Header di sicurezza HTTP: default sicuri, convalida delle opzioni, opzioni pericolose con nome esplicito. |
| `better-auth/better-auth` | 31 mila | 2026-12-04 (release v1.7.29) | MIT | Autenticazione completa in TypeScript: Zod ai confini, cookie e CSRF, redirect validati, `zizmor` in CI. |
| `fastify/fastify` | 37,5 mila | 2026-12-04 (release v5.12.8) | MIT | Server HTTP in produzione ovunque: limite del corpo, schemi di validazione, errori con codice. |

Letti per scegliere e poi scartati: `ring` (licenza), `ory/kratos` (ultimo push luglio), `nextauthjs/next-auth` (luglio), `auth0/node-jsonwebtoken` (giugno, JavaScript vecchio stile), `lucia` e `oslo` (ritirati o archiviati).

## 3. I pattern

Ogni pattern ha il conteggio «N/10»: quanti dei dieci repo lo usano, contato con `rg` nei cloni. Quando una regola vale solo per Rust o solo per TypeScript il conteggio resta su dieci e lo dice. Gli esempi sono righe vere con repo, percorso e licenza.

### P1. `unsafe` è vietato di default e ogni eccezione si spiega (Rust, 5/10 lo vietano, 4/10 scrivono SAFETY)

Regola: la libreria dichiara `forbid(unsafe_code)` o `deny`. Dove `unsafe` serve, ogni blocco ha un commento `// SAFETY:` che dice perché è corretto, e un lint ricorda di scriverlo.

Repo che vietano `unsafe`: `rustls`, `RustCrypto/utils`, `RustCrypto/password-hashes`, `rustsec`, `cargo-deny` (con `-Dunsafe_code` in `.cargo/config.toml`). Repo con commenti `// SAFETY`: `sudo-rs` (201), `utils` (44), `password-hashes` (12), `cargo-deny` (6). Repo con il lint `undocumented_unsafe_blocks`: `utils`, `password-hashes`, `sudo-rs` (3/10).

**Esempio**: `rustls` `rustls/src/lib.rs:293-295` (Apache-2.0 / ISC / MIT)
```rust
// Require docs for public APIs, deny unsafe code, etc.
#![warn(missing_docs, clippy::exhaustive_enums, clippy::exhaustive_structs)]
#![forbid(unsafe_code, unused_must_use)]
```

**Esempio**: `sudo-rs` `src/system/mod.rs:128-130` (Apache-2.0 / MIT)
```rust
    // SAFETY: Calling async-signal-unsafe functions after fork is safe as the program is single
    // threaded at this point according to the safety invariant of this function.
    let pid = cerr(unsafe { libc::fork() })?;
```

**Esempio**: `rustcrypto-utils` `Cargo.toml:59-62` (Apache-2.0 / MIT)
```toml
undocumented_unsafe_blocks = "warn"
unnecessary_safety_comment = "warn"
unwrap_in_result = "warn"
unwrap_used = "warn"
```

Perché: un `unsafe` senza spiegazione non si può rivedere. Il commento obbliga chi scrive a dire l'invariante, e chi rivede a controllarla.

### P2. I segreti vivono in un tipo che si azzera quando muore (Rust, 4/10)

Regola: una chiave, un tag o una password non sono un `Vec<u8>` qualunque. Hanno un tipo loro, con `Drop` che azzera la memoria. Passare da segreto a pubblico richiede una funzione con un nome che lo dice.

Repo: `rustls` (28 usi di `zeroize`), `RustCrypto/utils` (è il crate `zeroize`), `RustCrypto/password-hashes` (21), `sudo-rs` (`wipe_memory` per le password PAM).

**Esempio**: `rustls` `rustls/src/crypto/hmac.rs:24-32` (Apache-2.0 / ISC / MIT)
```rust
/// A secret HMAC tag, stored as a value.
///
/// The value is considered secret and sensitive, and is zeroized
/// on drop.
///
/// This is suitable if the value is (for example) used as key
/// material.
#[derive(Clone)]
pub struct Tag(PublicTag);
```

**Esempio**: `rustls` `rustls/src/crypto/hmac.rs:55-60` (Apache-2.0 / ISC / MIT)
```rust
impl Drop for Tag {
    #[inline(never)]
    fn drop(&mut self) {
        self.0.buf[..self.0.used].zeroize();
    }
}
```

**Esempio**: `sudo-rs` `src/pam/securemem.rs:84-95` (Apache-2.0 / MIT)
```rust
fn wipe_memory(memory: &mut [u8]) {
    use std::sync::atomic;

    let nonsense: u8 = 0x55;
    for c in memory {
        // SAFETY: `c` is safe for writes (it comes from a &mut reference)
        unsafe { std::ptr::write_volatile(c, nonsense) };
    }

    atomic::fence(atomic::Ordering::SeqCst);
    atomic::compiler_fence(atomic::Ordering::SeqCst);
}
```

Perché: un azzeramento normale può essere tolto dal compilatore. `zeroize` e la scrittura `volatile` con barriera no.

### P3. I segreti si confrontano a tempo costante (5/10)

Regola: token, tag, firme e hash non si confrontano con `==`. Si usa una funzione a tempo costante e il risultato negativo non dice dove sono finite le differenze.

Repo: `rustls` (`subtle::ConstantTimeEq`), `RustCrypto/utils` (crate `ctutils`), `RustCrypto/password-hashes` (`ct_eq` in `sha-crypt`), `jose` (`timingSafeEqual`), `better-auth` (`constantTimeEqual`, usata per segreti dei client, token SCIM e OTP).

**Esempio**: `rustls` `rustls/src/client/tls13.rs:1415-1420` (Apache-2.0 / ISC / MIT)
```rust
        let fin = match ConstantTimeEq::ct_eq(expect_verify_data.as_ref(), finished.bytes()).into()
        {
            true => FinishedMessageVerified::assertion(),
            false => {
                return Err(PeerMisbehaved::IncorrectFinished.into());
            }
```

**Esempio**: `better-auth` `packages/better-auth/src/crypto/buffer.ts:14-23` (MIT)
```ts
	const aBuffer = new Uint8Array(a);
	const bBuffer = new Uint8Array(b);
	let c = aBuffer.length ^ bBuffer.length;
	const length = Math.max(aBuffer.length, bBuffer.length);
	for (let i = 0; i < length; i++) {
		c |=
			(i < aBuffer.length ? aBuffer[i]! : 0) ^
			(i < bBuffer.length ? bBuffer[i]! : 0);
	}
	return c === 0;
```

**Esempio**: `jose` `src/lib/content_encryption.ts:111-116` (MIT)
```ts
async function timingSafeEqual(a: Uint8Array, b: Uint8Array): Promise<boolean> {
  const algorithm = { name: 'HMAC', hash: 'SHA-256' }
  const key = (await crypto.subtle.generateKey(algorithm, false, ['sign', 'verify'])) as CryptoKey

  const aHmac = await crypto.subtle.sign(algorithm, key, a as Uint8Array<ArrayBuffer>)
  return crypto.subtle.verify(algorithm, key, aHmac, b as Uint8Array<ArrayBuffer>)
}
```

Perché: un `==` esce al primo byte diverso. Chi misura i tempi ricostruisce il segreto un byte alla volta.

### P4. Le opzioni pericolose hanno un nome che fa paura e non sono nel percorso normale (4/10)

Regola: il default è sicuro. Disattivare una protezione richiede un nome come `dangerous` o `dangerously...`, o un oggetto a parte, così nella revisione si vede subito.

Repo: `rustls` (`.dangerous()` per saltare la verifica del certificato), `helmet` (`dangerouslyDisableDefaultSrc`), `sudo-rs` (`dangerous_extend` per l'ambiente), `better-auth` (`advanced.disableCSRFCheck` e `disableOriginCheck`, dentro il blocco `advanced`).

**Esempio**: `rustls` `rustls/src/client/config.rs:721-725` (Apache-2.0 / ISC / MIT)
```rust
    /// Access configuration options whose use is dangerous and requires
    /// extra care.
    pub fn dangerous(self) -> danger::DangerousClientConfigBuilder {
        danger::DangerousClientConfigBuilder { cfg: self }
    }
```

**Esempio**: `helmet` `middlewares/content-security-policy/index.ts:154-159` (MIT)
```ts
    if (rawDirectiveValue === null) {
      if (directiveName === "default-src") {
        throw new Error(
          "Content-Security-Policy needs a default-src but it was set to `null`. If you really want to disable it, set it to `contentSecurityPolicy.dangerouslyDisableDefaultSrc`.",
        );
      }
```

Perché: nessuno spegne una difesa per sbaglio se il nome dice cosa sta facendo, e un `grep dangerous` trova tutti i punti da rivedere.

### P5. L'input non fidato ha un limite, scritto come costante con il motivo (5/10)

Regola: ogni cosa che arriva da fuori ha una dimensione o un numero massimo. Il limite è una costante con nome e una riga che spiega perché quel valore. Si controlla prima di allocare o di lavorare.

Repo: `rustls` (messaggio di handshake a 64 KB invece di 16 MB), `jose` (`maxPBES2Count` a 10 000, `maxDecompressedLength`), `fastify` (`bodyLimit`, controllo di `content-length` prima di leggere), `sudo-rs` (`PAM_MAX_RESP_SIZE`, `MAX_LEN` dei token), `better-auth` (`maxPasswordLength`).

**Esempio**: `rustls` `rustls/src/conn/receive.rs:989-992` (Apache-2.0 / ISC / MIT)
```rust
        /// TLS allows for handshake messages of up to 16MB.  We
        /// restrict that to 64KB to limit potential for denial-of-
        /// service.
        const MAX_HANDSHAKE_SIZE: usize = 0xffff;
```

**Esempio**: `jose` `src/lib/key_management.ts:324-327` (MIT)
```ts
      const p2cLimit = maxPBES2Count ?? 10_000

      if (joseHeader.p2c > p2cLimit)
        throw new JWEInvalid(`JOSE Header "p2c" (PBES2 Count) out is of acceptable bounds`)
```

**Esempio**: `fastify` `lib/content-type-parser.js:253-259` (MIT)
```js
  const limit = options.limit === null ? parser.bodyLimit : options.limit
  const contentLength = Number(request.headers['content-length'])

  if (contentLength > limit) {
    done(new FST_ERR_CTP_BODY_TOO_LARGE(), undefined)
    return
  }
```

Perché: senza limite un solo messaggio può riempire la memoria o far girare la CPU per ore. Il valore di `p2c` in un token JWE lo decide chi attacca.

### P6. Ai confini si convalida e si rifiuta tutto ciò che non è nella lista ammessa (6/10)

Regola: il dato che entra passa da uno schema o da un controllo a lista ammessa. Campi sconosciuti, schemi pericolosi o caratteri fuori lista fanno fallire la richiesta. Non si ripara l'input: si rifiuta.

Repo: `rustsec` (`#[serde(deny_unknown_fields)]`), `better-auth` (Zod), `helmet` (nome della direttiva con regex, duplicati rifiutati), `sudo-rs` (`is_safe_tz`: solo caratteri stampabili, niente `..`), `jose` (controllo del tipo di ogni campo dell'intestazione), `fastify` (schemi JSON e convalida delle opzioni all'avvio).

**Esempio**: `sudo-rs` `src/sudo/env/environment.rs:151-154` (Apache-2.0 / MIT)
```rust
    !contains_subsequence(check_value, "..".as_bytes())
        && is_printable(check_value)
        && check_value.len() < PATH_MAX as usize
}
```

**Esempio**: `better-auth` `packages/core/src/utils/redirect-uri.ts:95-101` (MIT)
```ts
	if (DANGEROUS_URL_SCHEMES.includes(u.protocol)) {
		ctx.addIssue({
			code: "custom",
			message: "URL cannot use javascript:, data:, or vbscript: scheme",
		});
		return;
	}
```

**Esempio**: `rustsec` `cargo-audit/src/config.rs:21-23` (Apache-2.0 / MIT)
```rust
#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct AuditConfig {
```

Perché: un campo sconosciuto di solito è un errore di scrittura che spegne una protezione in silenzio. Un URL `javascript:` salvato oggi esegue codice quando qualcuno lo apre domani.

### P7. I programmi si lanciano con programma e argomenti, mai con una stringa di shell (Rust, 5/10)

Regola: `Command::new("programma").arg(...)`. Mai `sh -c` con testo che contiene dati esterni. Prima di un valore che viene da fuori si mette `--`, così non può essere letto come opzione.

Repo: `rustsec` (`cargo update` con `--`), `cargo-deny` (script e chiamate a `git`), `sudo-rs` (editor di `visudo`; `sh -c` compare solo nei test con testo fisso), `rustls` (strumenti di benchmark), `RustCrypto/utils` (`zlint`).

**Esempio**: `sudo-rs` `src/visudo/mod.rs:281-285` (Apache-2.0 / MIT)
```rust
        Command::new(&editor_path.0)
            .args(&editor_path.1)
            .arg("--")
            .arg(tmp_path)
            .spawn()
```

**Esempio**: `rustsec` `rustsec/src/fixer.rs:59-64` (Apache-2.0 / MIT)
```rust
        // There can be more than one version of a given package in the
        // lockfile, so we need to iterate over all of them.
        //
        // Before we do, we need to add -- so that a lockfile entry starting
        // with -- isn't interpreted as a flag by cargo.
        command.arg("--");
```

Perché: con una stringa di shell un nome di file come `a; rm -rf ~` diventa un comando. Con gli argomenti separati resta un nome.

### P8. Gli errori hanno un codice stabile e non raccontano segreti né aiutano chi attacca (4/10)

Regola: ogni errore ha un tipo o un codice fisso. Il messaggio non contiene chiavi, token o percorsi interni. Dove la differenza darebbe un'informazione a chi attacca (utente inesistente o password sbagliata, padding o tag), il messaggio è uno solo.

Repo: `jose` (`code` fisso su ogni classe, `JWEDecryptionFailed` uguale per ogni causa), `fastify` (`FST_ERR_...` con stato HTTP), `better-auth` (`INVALID_EMAIL_OR_PASSWORD`), `rustls` (`PeerMisbehaved` e altri enum, avvisi TLS standard).

**Esempio**: `jose` `src/util/errors.ts:318-324` (MIT)
```ts
export class JWEDecryptionFailed extends JOSEError {
  /** @ignore */
  static override code: JOSEErrorCode | (string & {}) = 'ERR_JWE_DECRYPTION_FAILED'

  /** A unique error code for {@link JWEDecryptionFailed}. */
  override code: JOSEErrorCode | (string & {}) = 'ERR_JWE_DECRYPTION_FAILED'
```

**Esempio**: `fastify` `lib/errors.js:111-116` (MIT)
```js
  FST_ERR_CTP_BODY_TOO_LARGE: createRequestError(
    'FST_ERR_CTP_BODY_TOO_LARGE',
    'Request body is too large',
    413,
    RangeError
  ),
```

**Esempio**: `better-auth` `packages/core/src/error/codes.ts:26-26` (MIT)
```ts
	INVALID_EMAIL_OR_PASSWORD: "Invalid email or password",
```

Perché: un messaggio diverso per «utente inesistente» e «password sbagliata» permette di scoprire quali email sono registrate.

### P9. Ogni regola di sicurezza ha un test che prova il rifiuto (10/10)

Regola: per ogni controllo c'è almeno un test che passa dati cattivi e verifica che vengano respinti. Il nome dice cosa viene respinto: `rejects_...`, `..._invalid`, `..._too_long`. Si prova anche il caso al bordo.

Repo con test dai nomi di rifiuto, contati con `rg`: `rustls` 161, `sudo-rs` 79, `rustsec` 22, `cargo-deny` 18, `RustCrypto/utils` 10, `password-hashes` 10, `jose` 77, `helmet` 18, `fastify` 225, `better-auth` più di mille.

**Esempio**: `rustls` `rustls/src/msgs/handshake_test.rs:43-48` (Apache-2.0 / ISC / MIT)
```rust
#[test]
fn rejects_short_random() {
    let bytes = [0x01; 31];
    let mut rd = Reader::new(&bytes);
    assert!(Random::read(&mut rd).is_err());
}
```

**Esempio**: `sudo-rs` `src/sudo/env/environment.rs:328-331` (Apache-2.0 / MIT)
```rust
            true
        );
        assert_eq!(is_safe_tz(b"/Europe/Amsterdam"), false);
        assert_eq!(is_safe_tz(b"/schaap/Europe/Amsterdam"), false);
```

Perché: un controllo che nessun test prova a rompere può sparire in un refactoring senza che nessuno se ne accorga.

### P10. La CI ha i permessi minimi e le azioni fissate (8/10 permessi, 6/10 SHA)

Regola: ogni workflow dichiara `permissions` all'inizio, di solito vuoto, e dà ai job solo ciò che serve. Le azioni di terzi si fissano al commit (SHA di 40 caratteri) con la versione in un commento. `checkout` usa `persist-credentials: false`. Un workflow dedicato (`zizmor`) controlla gli altri workflow.

Permessi di livello superiore nella maggior parte dei workflow: `rustls`, `RustCrypto/utils`, `rustsec`, `sudo-rs`, `jose`, `helmet`, `better-auth`, `fastify`. Azioni fissate per SHA (quasi tutte): `rustsec` 66 su 68, `sudo-rs` 39 su 39, `jose` 33 su 34, `helmet` 3 su 3, `better-auth` 78 su 78, `fastify` 54 su 55. `persist-credentials: false`: `rustls`, `rustsec`, `sudo-rs`, `jose`, `better-auth`, `fastify`. `zizmor`: `sudo-rs`, `better-auth`.

**Esempio**: `sudo-rs` `.github/workflows/zizmor.yml:9-23` (Apache-2.0 / MIT)
```yaml
permissions: {}

jobs:
  zizmor:
    name: Run zizmor
    runs-on: ubuntu-latest
    permissions:
      security-events: write # Required for upload-sarif (used by zizmor-action) to upload SARIF files.
    steps:
      - name: Checkout repository
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false

      - name: Run zizmor
```

Perché: un tag come `@v4` si può spostare. Se l'autore dell'azione viene compromesso, il tuo workflow esegue il suo codice con i tuoi permessi.

### P11. Le dipendenze si controllano in CI e si aggiornano con un bot (8/10 controllo, 9/10 bot)

Regola: la CI lancia un controllo di avvisi e licenze (`cargo deny`, `cargo audit`, `zizmor`, CodeQL) e un bot (Dependabot o Renovate) apre le PR di aggiornamento. Il lockfile è nel repo e la CI lo usa (`--locked`, `npm ci`, `--frozen-lockfile`). In `deny.toml` le licenze ammesse e le dipendenze vietate sono scritte con il motivo.

Repo con controllo in CI: `rustls` (`cargo-deny-action`), `RustCrypto/utils` e `password-hashes` (`cargo audit`), `rustsec`, `cargo-deny`, `sudo-rs` (`zizmor`), `jose` (CodeQL), `better-auth` (`zizmor`). Bot: tutti tranne `cargo-deny`. `deny.toml`: `rustls` e `cargo-deny`.

**Esempio**: `cargo-deny` `deny.toml:13-20` (Apache-2.0 / MIT)
```toml
[advisories]
unmaintained = "all"
unsound = "all"
ignore = []

[bans]
multiple-versions = "deny"
wildcards = 'deny'
```

Perché: la maggior parte degli attacchi alla catena di fornitura entra da una dipendenza. Un avviso si vede solo se qualcuno lo cerca ogni giorno, e il bot lo cerca.

### P12. Una `SECURITY.md` dice dove segnalare in privato (9/10)

Regola: il repo ha `SECURITY.md` in radice. Dice di non aprire una issue pubblica, indica un canale privato (pagina di sicurezza di GitHub o email), elenca che cosa mettere nella segnalazione e quali versioni ricevono correzioni.

Repo: tutti tranne `rustsec` (che pubblica gli avvisi e non ha la pagina in radice).

**Esempio**: `sudo-rs` `SECURITY.md:1-4` (Apache-2.0 / MIT)
```markdown
# Security policy
**Do not report security vulnerabilities through public GitHub issues.**

Instead, you can report them using [our security page](https://github.com/trifectatechfoundation/sudo-rs/security). Alternatively, you can also send them
```

Perché: chi trova un buco non deve avere come unica strada una issue pubblica.

### Visto in meno di 3 repo: non diventa regola

- Fuzzing in CI: 2/10 (`rustls` con CIFuzz, `password-hashes` con `fuzz/`). Consigliato per i parser, ma la scuola non lo impone.
- Flag dei cookie (`httpOnly`, `secure`, `sameSite`): 1/10 (`better-auth` ne è pieno). Qui la fonte è lo standard OWASP, non un campione di repo.
- Audit esterno nel repo: 2/10 (`rustls` in `audit/`, `sudo-rs` in `docs/audit`).
- Filtro dei percorsi con lista ammessa (path traversal): 1/10 (`sudo-rs`).
- Protezione da prototype pollution nel parser JSON: 1/10 (`fastify`).

## 4. Anti-pattern: come non si scrive

Tutti gli esempi di questa sezione sono nostri, non vengono da un repo.

**A1. `unwrap` su dati che arrivano da fuori.** Esempio nostro, non da un repo.
```rust
let port: u16 = req.headers().get("x-port").unwrap().to_str().unwrap().parse().unwrap();
```
Come si scrive: tipo dedicato e errore tipizzato, con il limite nel tipo.
```rust
let port = parse_port(req.headers().get("x-port")).map_err(Error::BadPort)?;
```

**A2. Segreto in un tipo normale che stampa tutto con `Debug`.** Esempio nostro, non da un repo.
```rust
#[derive(Debug, Clone)]
struct ApiKey(String);
tracing::info!(?key, "calling provider");
```
Come si scrive: tipo che si azzera al drop e `Debug` scritto a mano che non mostra il valore (P2). Mai nei log.

**A3. Token confrontato con `==`.** Esempio nostro, non da un repo.
```ts
if (req.headers.get("authorization") === `Bearer ${process.env.API_TOKEN}`) {
```
Come si scrive: `constantTimeEqual` o `timingSafeEqual` su byte, dopo avere controllato la lunghezza massima (P3).

**A4. Comando costruito come stringa di shell.** Esempio nostro, non da un repo.
```rust
Command::new("sh").arg("-c").arg(format!("git clone {url} {dir}"));
```
Come si scrive: `Command::new("git").arg("clone").arg("--").arg(url).arg(dir)`, e `url` convalidato prima (P6, P7).

**A5. Corpo letto senza limite.** Esempio nostro, non da un repo.
```ts
const body = await req.text();
```
Come si scrive: controlla `content-length`, leggi a pezzi fino al limite e rispondi 413 oltre (P5).

**A6. Messaggio di errore che distingue utente e password.** Esempio nostro, non da un repo.
```ts
if (!user) return fail("No such user");
if (!ok) return fail("Wrong password");
```
Come si scrive: un solo messaggio e un solo codice, `INVALID_EMAIL_OR_PASSWORD` (P8). Lo stesso tempo di risposta nei due casi.

**A7. Opzione che spegne la verifica con un nome innocuo.** Esempio nostro, non da un repo.
```ts
const client = makeClient({ verify: false });
```
Come si scrive: `makeClient({ dangerouslyDisableTlsVerification: true })`, ammesso solo nei test e con un commento sul perché (P4).

**A8. Azione di terzi su un tag mobile e permessi larghi.** Esempio nostro, non da un repo.
```yaml
permissions: write-all
steps:
  - uses: someone/deploy-action@main
```
Come si scrive: `permissions: {}`, permessi dati al job, azione fissata per SHA con la versione nel commento (P10).

**A9. `unsafe` che «tanto funziona».** Esempio nostro, non da un repo.
```rust
unsafe { std::str::from_utf8_unchecked(&buf) }
```
Come si scrive: `std::str::from_utf8(&buf)?`. Se `unsafe` serve davvero, `// SAFETY:` con l'invariante e un test che prova il caso limite (P1).

**A10. Token JWT letto senza lista di algoritmi.** Esempio nostro, non da un repo.
```ts
const claims = await verify(token, key);
```
Come si scrive: `jwtVerify(token, key, { algorithms: ["EdDSA"], issuer, audience, maxTokenAge: "5m" })`, con la chiave del tipo giusto. L'algoritmo non si prende dall'intestazione del token.

**A11. Segreto in un file o in un commit.** Esempio nostro, non da un repo.
```env
OPENAI_API_KEY=sk-live-...
```
Come si scrive: segreto in `autcir-secrets`, nel codice solo il nome della variabile. Il controllo `gitleaks` prima di ogni push resta obbligatorio.

## 5. Controlli automatici proposti

Ogni riga misura il nostro codice contro la scuola. «Disponibile» vuol dire che lo strumento è già installato su questo PC il 4/12/2026 (`command -v`). Dove lo strumento non c'è, la riga è una proposta e serve il via libera di Ciro prima di installare qualcosa.

| Codice | Cosa misura | Strumento | Soglia | Dove gira | Stato |
|---|---|---|---|---|---|
| SE-01 | `unsafe` vietato di default (P1) | `-Dunsafe_code` in `.cargo/config.toml` o `[lints.rust] unsafe_code = "forbid"` | 0 `unsafe` fuori da una lista di eccezioni scritta | pre-commit e gate | disponibile (clippy, rustc) |
| SE-02 | ogni `unsafe` ha `// SAFETY` (P1) | `clippy::undocumented_unsafe_blocks = "warn"` con `-D warnings` in CI | 0 blocchi senza commento | gate | disponibile (clippy) |
| SE-03 | niente `unwrap`/`expect`/`panic` nel codice di produzione | `clippy::unwrap_used`, `expect_used`, `panic`, `unwrap_in_result` | 0 fuori dai test | gate | disponibile (clippy) |
| SE-04 | segreti con tipo dedicato (P2) | `rg 'struct .*(Key\|Secret\|Token\|Password)'` e controllo che il tipo abbia `Drop` con `zeroize` e `Debug` scritto a mano | 100% dei tipi segreto | revisione e script | disponibile (rg); il crate `zeroize` va già deciso con il via libera |
| SE-05 | confronti a tempo costante (P3) | `rg '(token\|secret\|signature\|hmac\|digest).*(==\|!=)'` su Rust e TS | 0 trovati fuori da test | pre-commit | disponibile (rg) |
| SE-06 | opzioni pericolose con nome esplicito (P4) | `rg -i 'verify: *false\|rejectUnauthorized: *false\|danger_accept_invalid\|disable.*(csrf\|tls\|verif)'` | 0 senza `dangerous` nel nome e un commento | pre-commit | disponibile (rg) |
| SE-07 | limiti su input non fidato (P5) | revisione guidata: ogni `req.text()`, `req.json()`, `read_to_end`, `read_to_string` ha un limite | 0 senza limite | revisione e CI | disponibile (rg + revisione) |
| SE-08 | schemi ai confini (P6) | `rg '#\[derive\(.*Deserialize'` senza `deny_unknown_fields` sui tipi di configurazione; in TS `rg 'JSON.parse'` senza Zod nei 3 righe dopo | 0 su configurazioni e rotte | CI | disponibile (rg) |
| SE-09 | niente shell nei sottoprocessi (P7) | `rg 'Command::new\("(sh\|bash)"\)'`; in TS `rg 'child_process.*exec\('` e `shell: true` | 0 in produzione | pre-commit e gate | disponibile (rg) |
| SE-10 | errori senza segreti (P8) | revisione dei `format!`/template dentro errori e log: nessun valore di tipo segreto | 0 | revisione | disponibile (revisione) |
| SE-11 | test di rifiuto per ogni controllo (P9) | `rg -c 'fn (rejects\|.*_invalid\|.*_too_long)'` per modulo con validazione | almeno 1 test di rifiuto per controllo | gate | disponibile (rg, cargo test, bun test) |
| SE-12 | workflow con permessi minimi e azioni fissate (P10) | `rg 'uses: .*@(v?[0-9]\|main\|master)'` che non siano SHA di 40 caratteri; `rg -L '^permissions:'` | 0 azioni mobili, tutti i workflow con `permissions` | pre-commit | disponibile (rg); `zizmor` è proposta, serve via libera |
| SE-13 | licenze, avvisi e dipendenze vietate (P11) | `cargo deny check` con un `deny.toml` come quello di `cargo-deny` | 0 errori; `multiple-versions` e `wildcards` in `deny` | gate | `cargo-deny` disponibile, `deny.toml` da scrivere |
| SE-14 | avvisi sulle dipendenze JavaScript (P11) | `npm audit --omit=dev` e `bun pm` sul lockfile; lockfile usato con `--frozen-lockfile` | 0 avvisi alti o critici | CI | disponibile (npm, bun) |
| SE-15 | segreti nei file e nei commit | `gitleaks git . --redact` e `--pre-commit --staged` | 0 trovati | pre-commit e gate | disponibile (gitleaks); già nel gate di er0s |
| SE-16 | bot di aggiornamento attivo (P11) | esiste `.github/dependabot.yml` o `renovate.json` | 1 file | revisione una tantum | disponibile |
| SE-17 | `SECURITY.md` presente (P12) | `test -f SECURITY.md` e controllo che contenga un canale privato | 1 file con indirizzo o link | CI | disponibile |
| SE-18 | `unsafe` e memoria in Rust con Miri | `cargo miri test` sui moduli con `unsafe` | 0 errori | notturno | `cargo-miri` disponibile |
| SE-19 | fuzzing dei parser (visto in 2/10, non è regola) | `cargo-fuzz` | un bersaglio per parser di input esterno | notturno | proposta, serve via libera (non installato) |
| SE-20 | analisi dei workflow GitHub | `zizmor` | 0 avvisi alti | CI | proposta, serve via libera (non installato) |

Nota di stato: il 4/12/2026 in `er0s_harness` non ci sono `deny.toml`, `clippy.toml` né `.github/dependabot.yml` (misurato con `ls`, sola lettura). Il gate lancia già `gitleaks`. Qui sopra SE-13 e SE-16 sono quindi i due passi più economici da fare per primi, perché `cargo-deny` è già installato.

## 6. Ordine di adozione consigliato

1. Subito, senza nuovi strumenti: SE-01, SE-02, SE-03, SE-05, SE-06, SE-09, SE-12, SE-15 (clippy, rg, gitleaks).
2. Con un file di configurazione da scrivere: SE-13 (`deny.toml`) e SE-16.
3. Dopo il via libera di Ciro: SE-19, SE-20.
