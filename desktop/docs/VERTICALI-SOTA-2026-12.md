# Verticali specialisti di Kepler: stato dell'arte di dicembre 2026

Scritto il 4/12/2026. Fonti lette il 4/12/2026, salvo dove indicato.

## Come si legge

Ogni verticale ha: cosa sa fare, le skill che riceve, i server MCP, i controlli automatici, il modello e le fonti con data.

Regola di Ciro: **nessuno strumento o dipendenza nuova senza il suo sì.** Per questo ogni verticale ha due liste.

- **Già nostro o solo testo.** Skill e regole scritte nel repo, strumenti già installati sul PC. Entrano subito.
- **Strumento nuovo da approvare.** Nome, licenza, costo (deve essere 0) e motivo. Sono tutti raccolti nell'ultima sezione. **Non è stato installato niente.**

Modelli: Sonnet lavora, Opus giudica (`v04-security`, `v09-code-review`, come in `launchPolicy.ts`), mai Fable.

Come entrano nei pane: le skill stanno in `src/server/brain/specialistSkills/` (24 skill). Kepler le mette tra le skill approvate. Ogni verticale riceve la sua lista (`verticalSkills.json`) e il pane la legge da `.kepler/skills/<nome>.md`. Un verticale con una lista carica solo quelle skill, per questo ogni lista comincia da `engineering-governance`. Lo stato salvato di una installazione vecchia riceve le skill che gli mancano, senza toccare quelle che il titolare ha già cambiato o messo in quarantena. `scripts/er0sSetup.mjs` assegna anche le liste extra per er0s (Rust). Il test `specialistSkills.test.ts` controlla che ogni verticale abbia le sue skill, che ogni skill esista, sia sicura (scansione contro le istruzioni nascoste), sotto i 12.000 caratteri e con la licenza dichiarata.

Limite noto: i pane hanno ancora poche scritture ammesse (`launchPolicy.ts`, lavoro di un altro agente). Le skill dicono quali comandi lanciare, ma il pane si ferma a chiedere finché l'elenco dei comandi per verticale non c'è.

---

## 1. Frontend (`v03-frontend`, e `v10-product-ux` per il disegno)

**Cosa sa fare.** Costruisce e controlla pagine per un marchio senza ridisegnarle. Legge o estrae il DESIGN.md del marchio. Controlla le 11 misure, il contrasto AAA, i bersagli da 44-48 px e il focus. Scrive il confronto «c'era / c'è». Scrive prompt per immagini, video e schermate con i colori del marchio.

**Regole fisse (skill `frontend-fixed-rules`).**
1. Mai ridisegnare o togliere una funzione senza il sì del titolare.
2. Un DESIGN.md per marchio, estratto dal kit del marchio, sempre dinamico: i componenti leggono i token, mai un colore scritto a mano.
3. 11 misure: 360, 390, 412, 768x1024, 820x1180, 1024x768, 1180x820, 940, 1280, 1440, 1920.
4. WCAG 2.2 AAA dove si può (testo 7:1, testo grande 4,5:1). Dove non si può, si scrive quale criterio cade e perché.
5. Bersagli 44 px, 48 px per le azioni principali al tocco. Focus sempre visibile.
6. Confronto prima e dopo con la lista «c'era / c'è».

**Skill (7), più `frontend-engineering` che c'era già.**

| Skill | Che cosa dà | Fonte |
|---|---|---|
| `frontend-fixed-rules` | Le regole fisse qui sopra, in una pagina | nostra |
| `frontend-design-md-format` | Il formato DESIGN.md: token YAML e prosa, sezioni nell'ordine, riferimenti | spec DESIGN.md, Apache-2.0 |
| `frontend-extract-design-md` | Come estrarre il DESIGN.md dal kit, dal codice o dal sito vivo, con `chrome-autcir`, senza inventare | extract-design-md, Apache-2.0 |
| `frontend-visual-craft` | Gusto: 2 famiglie di font, 3 corpi, niente decorazioni senza scopo, movimento calmo | gemini-frontend-design, Apache-2.0 |
| `frontend-a11y-audit` | Verifica fissa con gli strumenti che abbiamo: 11 misure, albero di accessibilità, tastiera, etichette, bersagli, contrasto | a11y-debugging, Apache-2.0 |
| `frontend-web-platform` | Prima la piattaforma web di oggi, poi le librerie; mappa del corso web.dev | modern-web-guidance, Apache-2.0 |
| `frontend-media-prompts` | Prompt per Nano Banana, Veo 3.1 e schermate | guide Google Cloud (fatti parafrasati), enhance-prompt, Apache-2.0 |

Il verticale riceve 9 skill: queste 7 più `engineering-governance` e `frontend-engineering`.

**MCP.** Quelli già nostri: `chrome-autcir` (chrome-devtools-mcp: snapshot, schermate, console, rete, Lighthouse, emulazione) e `obscura-web`. Niente server nuovi.

**Controlli automatici.** Lighthouse accessibilità dal server `chrome-autcir`. Console a zero errori. `scrollWidth <= innerWidth` a ogni misura. Elenco «c'era / c'è». Nuovo da approvare: controllo del DESIGN.md con lo strumento ufficiale (vedi sezione strumenti).

**Modello.** Sonnet per costruire. Un Opus a freddo per giudicare, ma la grafica si giudica a occhio, non con i test.

### Cosa è entrato e cosa è stato scartato (frontend)

Tutti i file scaricati stanno in `~/.cache/kepler-skill-sorgenti/<nome>` e non sono mai stati eseguiti. Letti per intero: la skill `gemini-frontend-design`, la spec DESIGN.md, l'esempio `atmospheric-glass`, `extract-design-md` con il suo script, `enhance-prompt`, `a11y-debugging` con gli snippet. Le guide per framework di `extract-design-md` e le 17 cartelle di guide di `modern-web-guidance` sono state scorse e passate a una ricerca di istruzioni sospette (ignora le istruzioni, esfiltra, `curl | sh`, chiavi): nessuna trovata. Tutte le licenze sono Apache-2.0 (file `LICENSE` di ogni repo).

| Fonte | Entrato | Scartato e perché |
|---|---|---|
| `gemini-frontend-design` (demolab, commit 6a5e364, 27/11/2026) | Disciplina dei font e dei corpi, elenco «da evitare», tempi del movimento, `prefers-reduced-motion`, controllo prima della consegna | L'obbligo di un hero grande a tutta larghezza: porta a ridisegnare e va contro la regola «mai ridisegnare». Contrasto «AA»: noi puntiamo ad AAA. Solo 390 px: noi 11 misure. Lo strumento `generate_image`: dipende dall'ambiente. |
| `design.md` spec (commit db977b3, 17/11/2026, versione alpha) | Tutto il formato: token, sezioni, riferimenti esterni | Il linter `@google/design.md` (pacchetto npm 0.4.1): è uno strumento nuovo, va approvato. |
| `extract-design-md` (stitch-skills, commit 1554597, 4/12/2026) | Il metodo in 4 fasi e la lista di controllo | Lo script con puppeteer (dipendenza nuova: usiamo `chrome-autcir`). L'integrazione con Stitch (servizio esterno). Il campo `allowed-tools` con `stitch*:*`. |
| `enhance-prompt` (stitch-skills) | La struttura del prompt per schermate | Il rimando al sito Stitch e il suggerimento con emoji: servizio esterno. |
| `modern-web-guidance` (GoogleChrome, commit 9eb7c28, 30/11/2026, skill 2026_11_26) | Niente da copiare: **già nostra**. La skill `frontend-web-platform` dice quando usarla | La nostra copia in `~/.claude/skills` è più vecchia (skill 2026_11_16): 26 guide diverse e 3 nuove. Aggiornarla è una decisione del titolare. Il comando usa `npx modern-web-guidance@latest`, cioè scarica da rete a ogni uso. |
| `a11y-debugging` (chrome-devtools-mcp, commit dff6128, 3/12/2026) | Il flusso, gli snippet per etichette, bersagli e pagina | Lo snippet del contrasto controlla solo AA e ignora trasparenze e immagini: la nostra skill chiede 7:1 e dice quando è una stima a occhio. |
| Guida prompt Nano Banana (Google Cloud, 6/3/2026) | Fatti parafrasati: formule, testo tra virgolette, riferimenti | Nessun testo copiato: licenza non dichiarata. |
| Guida prompt Veo 3.1 (Google Cloud, 16/10/2025) | Fatti parafrasati: formula, parole di camera, audio, durate 4/6/8 s | Nessun testo copiato. La pagina dice «generalmente disponibile» in un punto e «anteprima» in un altro: controllare la pagina del prodotto prima di promettere un formato. |
| web.dev/learn/design | Solo la mappa dei 16 moduli | Nessun testo copiato: la pagina non dichiara la licenza. |

---

## 2. Rust backend (`v02-backend`, extra er0s)

**Cosa sa fare.** Servizi asincroni con axum e tokio, errori tipizzati, niente panico nel codice di produzione, chiamate con timeout, test e lint prima di dire «fatto».

**Fatti (fonti del 4/12/2026).** Rust stabile 1.100.1 (27/11/2026). axum 0.8.9 (14/4/2026). tokio 1.54.1 (21/10/2026), la 1.54 chiede Rust 1.85. thiserror 2.0.21. sqlx 0.9.1 (17/11/2026). cargo-nextest 0.9.152. cargo-deny 0.22.3 (3/12/2026). Da Cargo 1.97 `CARGO_BUILD_WARNINGS=deny` sostituisce `-D warnings` e non invalida la cache. Clippy `pedantic` è spento di default e ha falsi positivi voluti: non esiste un modo di accenderlo solo sul codice nuovo, si mette l'attributo nel modulo nuovo.

**Skill.** `rust-backend-practice`, `rust-test-and-lint-gate` (e `security-supply-chain-checks`, con er0s).

**MCP.** Nessuno da aggiungere. Non esiste un server MCP ufficiale per Rust o cargo. Quelli della comunità (`rust-analyzer-mcp`, MIT; `rust-mcp-server`, Unlicense) non servono: `cargo` da shell e l'LSP già presente bastano.

**Controlli.** `cargo fmt --all -- --check`, clippy con avvisi negati, `cargo nextest run -p <crate> --no-fail-fast --locked`, `cargo deny check`. Già sul PC: nextest, deny, machete, clippy, rust-analyzer. Da approvare: `cargo-audit`.

**Cose trovate in er0s da decidere (non toccate).** Il repo usa `tokio-postgres`, non sqlx: la skill lo dice e non spinge a cambiare. Non c'è un `deny.toml`, e `cargo-deny` non è nel `gate.sh`. La toolchain è fissata a 1.99.0, tokio è alla 1.53.3: alzarle è una decisione di coordinamento.

**Modello.** Sonnet scrive, Opus rivede.

Fonti: github.com/rust-lang/rust/releases, github.com/tokio-rs/axum/releases, github.com/tokio-rs/tokio/releases, github.com/launchbadge/sqlx, github.com/nextest-rs/nextest/releases, doc.rust-lang.org/clippy/usage.html, embarkstudios.github.io/cargo-deny. Le pagine di documentazione spesso non mostrano la data.

---

## 3. Postgres (`v06-database`)

**Cosa sa fare.** Isolamento per tenant con RLS provata, migrazioni che non bloccano una tabella viva, indici vettoriali, prova a vuoto su una copia dei dati veri.

**Fatti (manuale PostgreSQL, 4/12/2026).** PostgreSQL 19.0 è uscito il 19/11/2026. Correnti: 18.7 e 17.12. Il proprietario di una tabella ignora la RLS se non c'è `FORCE ROW LEVEL SECURITY`. Senza policy non si vede nessuna riga. I controlli di chiave esterna ignorano la RLS. `lock_timeout` non serve se `statement_timeout` è uguale o minore. `NOT VALID` poi `VALIDATE CONSTRAINT` non scandisce la tabella. `CREATE INDEX CONCURRENTLY` non sta in una transazione e può lasciare un indice invalido. pgvector 0.8.7: HNSW è la scelta di base (`m` 16, `ef_construction` 64, `ef_search` 40). Squawk 2.74.0 (23/11/2026, Apache-2.0) con comando `check`.

**Skill.** `postgres-rls-tenancy`, `postgres-safe-migrations`, `postgres-pgvector`, più `ops-backup-restore-proof`.

**MCP.** Il server Postgres di riferimento è archiviato. Postgres MCP Pro (Crystal DBA, MIT, terzi), Google MCP Toolbox (Apache-2.0), Supabase e Neon (servizi con account) **non si usano**: servono un permesso in più e non danno più di `psql` in sola lettura. Se un giorno serve uno, passa dal titolare.

**Controlli.** `squawk --pg-version=18 --assume-in-transaction --reporter=json migrations/*.sql` (già installato, 2.74.0). `scripts/test-db.sh` per la prova su database usa e getta. Interrogazioni di catalogo per le tabelle con RLS non forzata e per gli indici invalidi.

**Cose trovate in er0s da decidere.** Su 237 migrazioni solo 4 contengono `ENABLE ROW LEVEL SECURITY` e 4 `FORCE`: probabilmente c'è una funzione d'aiuto. Va contato prima di dire che la RLS copre tutto. Il Postgres del PC è 18.6, una minore indietro.

**Modello.** Sonnet scrive. Opus giudica ogni migrazione che tocca dati o ruoli.

Fonti: postgresql.org/docs/current (ddl-rowsecurity, sql-altertable, sql-createindex, runtime-config-client), postgresql.org/support/versioning, github.com/sbdchd/squawk, github.com/pgvector/pgvector.

---

## 4. Sicurezza (`v04-security`, giudice `v09-code-review`)

**Cosa sa fare.** Controlla un cambio con la lista OWASP 2025, guarda le dipendenze, difende gli agenti dal testo ostile, fa la revisione a freddo in sola lettura.

**Fatti.** OWASP Top 10:2025 (A01 controllo degli accessi, A03 catena di fornitura, A10 gestione delle eccezioni). ASVS 5.0.0 (30/5/2025). OWASP Top 10 per applicazioni agentiche 2026 (9/12/2025; i dieci rischi stanno in un PDF **non letto**: da leggere prima di citarli). La scheda OWASP sulla prompt injection chiede privilegi minimi, approvazione umana legata all'azione e confine imposto dal codice. Anthropic (24/11/2025) dice che le sue difese riducono il rischio e non lo tolgono. gitleaks 8.30.1 (21/3/2026): il mantenitore lo dichiara completo e passa a un successore ancora in candidato al rilascio. Nel testo di OWASP 2025 la pagina non dice cosa è cambiato dal 2021: la skill non lo afferma.

**Skill.** `security-owasp-2025`, `security-supply-chain-checks`, `security-agent-untrusted-input`, `security-cold-review` (più `security-assessment` e `dependency-management` che già c'erano).

**MCP.** Nessuno. Semgrep MCP è archiviato dal 28/10/2025. Per OSV-Scanner non esiste un server ufficiale. Meglio i comandi nel gate.

**Controlli.** Già presenti: `cargo deny check`, `gitleaks git --redact -v`, `gitleaks dir --redact -v .`, `npm audit signatures`, `shellcheck`. Da approvare: `cargo audit`, `osv-scanner scan source -r .`, `cargo cyclonedx`.

**Modello.** Opus, in sola lettura, con contesto nuovo.

Fonti: top10.owasp.org/2025, asvs.owasp.org, genai.owasp.org (LLM 2025 e applicazioni agentiche 2026), cheatsheetseries.owasp.org (LLM Prompt Injection Prevention), anthropic.com/research/prompt-injection-defenses, code.claude.com/docs/en/security, github.com/gitleaks/gitleaks, github.com/google/osv-scanner, slsa.dev/spec/v1.1/levels, docs.npmjs.com/generating-provenance-statements.

---

## 5. QA e browser (`v07-qa`)

**Cosa sa fare.** Collauda con la sessione vera del ruolo, su tutte le 11 misure, con console pulita, CRUD fino in fondo e controlli di accessibilità.

**Fatti.** Playwright 1.65.2 (1/12/2026): dalla 1.65 il testo che il browser non mostra esce dagli snapshot, e può rompere vecchi test. `storageState` per ruolo, con la cartella nel `.gitignore`. Lo scanner axe è una base, la pagina avverte che molti problemi si trovano solo a mano. chrome-devtools-mcp 1.15.0 (2/12/2026, Apache-2.0): per default manda statistiche d'uso a Google e può mandare indirizzi a CrUX, si spengono con i suoi flag; la copia sul PC è la 1.13.0. Lighthouse 13.7.0 (2/12/2026).

**Skill.** `qa-real-session-acceptance`, `qa-browser-tools`, `frontend-a11y-audit` (più `quality-assurance`).

**MCP.** Già nostri: `chrome-autcir`, `obscura-web`. Playwright MCP e la sua CLI esistono, ma non servono: `chrome-autcir` copre le stesse prove.

**Controlli.** Lighthouse accessibilità da `chrome-autcir`, 11 misure con controllo di `scrollWidth`, console a zero, `git check-ignore` sulla cartella delle sessioni. Già sul PC: Playwright con Chromium, Firefox e WebKit (utile per Safari). Nuovo da approvare: `@playwright/test` e axe nel progetto, se vogliamo test ripetibili nel gate.

**Modello.** Sonnet esegue, Opus giudica il risultato.

Fonti: github.com/microsoft/playwright/releases, playwright.dev/docs/auth, playwright.dev/docs/accessibility-testing, github.com/ChromeDevTools/chrome-devtools-mcp, github.com/GoogleChrome/lighthouse.

---

## 6. Rilascio e operazioni (`v05-devops`, `v12-release`)

**Cosa sa fare.** Scrive unità systemd con confini, prova il ripristino dei backup, rilascia un nodo alla volta con ritorno indietro pronto e sorveglia a lungo.

**Fatti.** systemd 262: `ProtectSystem` vale `true`, `full` o `strict`, e `NoNewPrivileges`, `PrivateTmp` e `ProtectHome` sono spenti di default. `MemoryHigh` rallenta, `MemoryMax` taglia, `MemorySwapMax` limita lo swap: un servizio con tetto di memoria deve avere anche il tetto dello swap. PostgreSQL: copia di base più archivio del log permettono il ripristino a un istante, `pg_dump` da solo no. `pg_verifybackup` controlla una cartella di backup. pgBackRest 2.60.1 (16/11/2026, MIT). Libro SRE: rilascio graduale con canary, ritorno indietro con correzione mirata, budget d'errore (a budget finito solo urgenze e sicurezza). Non esiste una soglia ufficiale per `systemd-analyze security`: la decide il titolare.

**Skill.** `ops-systemd-hardening`, `ops-backup-restore-proof`, `ops-release-and-watch` (più `devops-infrastructure`, `incident-response`, `release-management`).

**MCP.** Nessun server ufficiale per systemd, pgBackRest o rilasci. Solo testo e script nel gate.

**Controlli.** Già presenti: `systemd-analyze verify` e `security`, `pg_verifybackup`, `pg_restore --list`, `pg_basebackup`, `shellcheck`. Prova di ripristino su un database usa e getta con conteggi, su un timer settimanale. Da approvare: pgBackRest.

**Modello.** Sonnet prepara, Opus giudica il rilascio. Ogni rilascio ha il suo sì in chat.

Fonti: freedesktop.org/software/systemd/man/latest (systemd.exec, systemd.resource-control), postgresql.org/docs/current/continuous-archiving.html, github.com/pgbackrest/pgbackrest, sre.google/sre-book/release-engineering, sre.google/workbook/error-budget-policy.

---

## 7. Agenti e MCP (`v08-ai-agents`)

**Cosa sa fare.** Sceglie quali server un pane può usare, scrive hook che bloccano davvero, skill che si caricano ovunque e sub-agenti con gli strumenti giusti.

**Fatti.** La versione corrente della specifica MCP è la **2026-07-28** (letta sulla pagina delle versioni il 4/12/2026), la precedente definitiva è la 2025-11-25. Una seconda lettura dice che sessioni e handshake `initialize` sono tolti, che c'è una chiamata di scoperta obbligatoria e che roots, sampling e logging sono deprecati: la skill lo segna come da ricontrollare. Hook di Claude Code: exit 2 blocca su prima dello strumento, stop e stop del sub-agente, non dopo; un hook scaduto non blocca; le regole dure vanno nei permessi o in un hook con `onFailure: "block"`. Skill (formato aperto): nome uguale alla cartella, descrizione sotto 1024 caratteri, corpo sotto 500 righe. `tools` esplicito per ogni sub-agente. `--strict-mcp-config` carica solo i server indicati. mcpfs (OpenAI, Apache-2.0, Rust, letto il 4/12/2026): monta server MCP come cartella di sola lettura con gli strumenti come script; il README dice «developer demo, not production ready»; solo server fidati; una chiamata scaduta può aver già cambiato lo stato. GitHub MCP ufficiale (MIT, v2.3.0 del 24/11/2026) ha la modalità di sola lettura. Esiste un altro progetto con lo stesso nome (`airshelf/mcpfs`) che legge le credenziali di `~/.claude.json`: non va usato.

**Skill.** `agents-mcp-protocol-trust`, `agents-claude-code-hooks-subagents`, `agents-mcpfs-usage`, `security-agent-untrusted-input`.

**MCP, un server per verticale.** Oggi i pane ricevono tutti i server abilitati in Kepler (filesystem e memoria). La proposta è un server per verticale, da fare dopo il sì: lettura GitHub per `v09-code-review`, `mcpfs-er0s` montato in sola lettura per tutti. Il montaggio non è ancora usabile da un pane perché `ls` non è tra i comandi ammessi (limite 2 di `AVVIO-ER0S-IN-KEPLER.md`).

**Controlli.** `claude --strict-mcp-config --mcp-config <file>`: l'elenco dei server deve essere solo quello dichiarato. Il test di questa PR controlla nome, lunghezza e licenza di ogni skill. Per i sub-agenti: ogni file ha `tools:`. `deploy/claude-hooks/installa.sh --verifica` in er0s. Già presenti sul PC: `claude`, `herdr`, `gitleaks`, `fusermount3`, `mcpfs`. **Da verificare:** il programma di montaggio `mcpfs-fusefs` non è in `~/.local/bin`.

**Modello.** Sonnet lavora, Opus giudica ogni cambio di permessi.

Fonti: modelcontextprotocol.io/specification/versioning, code.claude.com/docs/en/hooks, /skills, /sub-agents, /mcp, /security, agentskills.io/specification, github.com/openai/mcpfs, github.com/github/github-mcp-server, github.com/modelcontextprotocol/servers.

---

## Strumenti nuovi da far approvare

Nessuno è installato. Costo 0 per tutti. Ordine: dal più utile.

| Strumento | Licenza | Verticale | Motivo |
|---|---|---|---|
| `@google/design.md` (linter, 0.4.1) | Apache-2.0 (file LICENSE del repo) | frontend | Controlla un DESIGN.md: riferimenti rotti, contrasto, duplicati. Senza, la skill dice di controllare a mano i tre criteri. |
| `deny.toml` in er0s e `cargo deny check` nel gate | Apache-2.0 OR MIT (lo strumento c'è già) | Rust, sicurezza | È un file di configurazione, non un programma. Oggi la catena di fornitura Rust non è nel gate. Tocca er0s: decide chi coordina. |
| `osv-scanner` | Apache-2.0 | sicurezza | Legge i lockfile di Cargo e npm in un solo passo. |
| `cargo-audit` 0.23.0 | Apache-2.0 OR MIT | Rust, sicurezza | **Facoltativo:** `cargo deny check` copre già gli avvisi RustSec. Serve solo se si vuole un secondo controllo. |
| `@playwright/test` e `@axe-core/playwright` in `ui/` | Playwright Apache-2.0. Licenza di axe-core **da verificare** (non letta) | QA, frontend | Test delle 11 misure e della console ripetibili nel gate. Playwright e i browser sono già sul PC. |
| pgBackRest 2.60.1 | MIT | operazioni | Backup, `verify` e ripristino a un istante. Oggi si usa `pg_dump` e `pg_basebackup` a mano. |
| Aggiornare `chrome-devtools-mcp` da 1.13.0 a 1.15.0, con i flag che spengono le statistiche d'uso e CrUX | Apache-2.0 | frontend, QA | Versione nuova e privacy. Oggi manda statistiche a Google per default. |
| Aggiornare la copia locale di `modern-web-guidance` (skill 2026_11_26) | Apache-2.0 | frontend | La nostra è più vecchia di 10 giorni: 26 guide cambiate, 3 nuove. |
| `cargo-cyclonedx` | Apache-2.0 | sicurezza | Solo se un cliente chiede un elenco dei componenti (SBOM). |

Decisioni di coordinamento che non sono strumenti: alzare Rust a 1.100.1 e tokio a 1.54, aggiornare Postgres del PC a 18.7, contare le tabelle con RLS in er0s, verificare il montaggio `mcpfs-fusefs`.

**Non servono, spiegato.** Playwright MCP e CLI (c'è `chrome-autcir`). Lighthouse a riga di comando (c'è `lighthouse_audit`). Semgrep MCP (archiviato). Server MCP Postgres, Supabase, Neon (più permessi, nessun vantaggio sopra `psql` in sola lettura). Server MCP per Rust della comunità. `skills-ref` (il test del repo controlla già nome, lunghezza e licenza). Passare da `tokio-postgres` a sqlx (il repo non lo usa, non c'è motivo oggi).

## Cosa non è stato verificato

Molte pagine di documentazione non mostrano la data: dove è così il testo dice «data non visibile» nella skill. Alcune licenze non sono state lette sulla pagina (axe-core, playwright-cli, lighthouse-ci, Snyk e Trivy MCP): non sono usate. I dettagli della specifica MCP 2026-07-28 oltre alla pagina delle versioni arrivano da una seconda lettura e sono segnati come da ricontrollare. I dieci rischi OWASP per le applicazioni agentiche 2026 stanno in un PDF che non è stato letto.
