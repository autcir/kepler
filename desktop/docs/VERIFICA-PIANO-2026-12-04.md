# Verifica del piano di Kepler, 4/12/2026 (sola lettura)

Base: `main` a `0e31b27`, albero pulito. Letti codice, test e documenti. **Non ho lanciato** test, build, server o herdr: dove scrivo «test» intendo che il test esiste nel repo, non che l'ho visto passare. Percorsi relativi alla radice del repo.

Stati: FATTO, PARZIALE, MANCA, FATTO MA ROTTO.

## Risposta breve

Il piano non è implementato alla perfezione. Il cuore c'è (dispatch su Herdr, monitor, vault, webhook, inviti). Mancano o sono rotte cinque cose che contano per un team vero:

1. Il passo successivo di un piano non parte da solo: viene solo segnato «ready».
2. Il collegamento a Herdr è polling della CLI ogni 4,5 s. Il socket è scritto ma non usato.
3. Il login OIDC non si completa: manca la rotta di ritorno.
4. Il ramo chiuso (`closedLoop`) segna «completed» i passi senza eseguirli.
5. Le verticali sono 12 generiche di software: nessuna per Rust/Postgres vero, siti dei clienti, social, video.

## P0

| # | Stato | Prova |
|---|---|---|
| 1 Dispatch DAG | **PARZIALE** | Non va solo su OpenHands. `POST /brain/plans/:id/execute` (`src/server/brain/router.ts:807`) lancia **Herdr** se il repo ha `localPath` e l'agente non è OpenHands (`:901`, `spawnHerdrPane` `:966`, worktree `:918`). OpenHands solo come seconda scelta (`:1044`). Quando un pane finisce, `src/server/integrations/herdrLiveMonitor.ts:557-566` segna il passo `completed` e i dipendenti `ready`, **ma nessuno li lancia**: serve un nuovo `POST /execute` o `/autonomous/herdr/route-plan` (`herdrRouter.ts:655`). L'avanzamento scatta solo con stato nativo `done/completed` (`:438`); `running→idle` non avanza. Test: `src/server/brain/engine.test.ts:334-360` prova solo il blocco 403 e il 200, senza repo locale né Herdr. Nessun test del monitor che avanza (`herdr.test.ts` copre solo kill-switch e reconcile). |
| 1b Due difetti | **FATTO MA ROTTO** | `brain/router.ts:878`: se nessun passo è eleggibile, rilancia `plan.steps.slice(0, 1)`, cioè il primo passo anche se già completato. `autonomous/closedLoop.ts:513` mette `completed` a tutti i passi `ready/pending` senza eseguirli: l'esito del ciclo chiuso non prova niente. |
| 2 Collegamento a Herdr | **PARZIALE** | Polling: `herdrLiveMonitor.ts:271` (4500 ms), `:303` (max 8 sessioni per giro), ogni giro lancia `herdr pane read` (`herdr.ts:724`). `sendHerdrSocketRequest` esiste (`herdr.ts:1094`) ma **nessuno la chiama** (grep). Il socket è solo sondato (`:345`, `:418`). `agent wait` è usato solo da un tool del modello (`llmStream.ts:841`, blocca 10 s). `pane wait-output`: non usato. |
| 2b Terminale | **PARZIALE** | xterm.js c'è (`components/HerdrXtermSurface.tsx`) ma mostra il buffer testuale e manda tasti/prompt con la CLI (`herdr.ts:591`, `:615`). PTY vero con `node-pty`: `execution/webPtyManager.ts:38`, ma è una shell bash in una cartella, via **SSE + POST** (`webParityRouter.ts:967-1001`), non WebSocket, e non è collegata ai pane Herdr. |
| 2c Comandi Herdr | **PARZIALE** | `workspace create/close/list` FATTO (`herdr.ts:507`, `:1186`). `machine add` FATTO (`:835`), prova con `status server` (`:822`). **`machine reconnect` MANCA** (grep). Worktree: sono `git worktree` di Kepler in `~/.vdo/worktrees` (`integrations/missionWorktree.ts:42`), non comandi herdr. `reconcile` (`herdrLiveMonitor.ts:95`) parte solo dal pulsante `POST /autonomous/herdr/reconcile` (`herdrRouter.ts:456`), non all'avvio di `server.ts`. |
| 3 Pool MCP stdio | **PARZIALE** | Pool persistente FATTO: riuso dello stesso PID (test `p0p1p2.test.ts:231`), max 8 con LRU, scadenza 5 min, pulizia ogni 30 s dei processi morti (`integrations/mcpStdio.ts:9-10`, `:260-270`). **Manca** controllo di salute periodico e riavvio automatico: un processo morto viene ricreato solo alla chiamata dopo. `tools/list` salva solo i **nomi**, tagliati a 30, e solo quando qualcuno preme «prova» (`storeCatalogRouter.ts:382-396`). Gli schemi non si salvano; il Brain non li riceve come memoria. |
| 4 Chiave del Vault | **PARZIALE** | Non è più effimera nel caso normale: ordine variabile d'ambiente → file `0600` → effimera (`security.ts:277-300`). `server.ts:56-58` configura sempre il file `.kepler-vault.key`; Electron usa `src/main/workspaceKey.ts`. Test `p0p1p2.test.ts:66-91`. **Restano due buchi**: (a) `daemon.ts` (comando `daemon`) non chiama `configureVaultKeyFile`: senza `AUTCIR_ENCRYPTION_KEY` il suo vault è effimero e non apre i segreti sigillati dal server; (b) se la scrittura del file fallisce si cade nella chiave effimera senza fermarsi (solo un flag in `api.ts:336`). La chiave sta nella stessa cartella dei dati che protegge. |

## P1

| # | Stato | Prova |
|---|---|---|
| 5 Sessione | **PARZIALE** | Cookie `HttpOnly` sì, `Secure` solo se https, ma **`SameSite=Lax`**, non Strict (`security.ts:335`, `:339`; `api.ts:197`). CSRF: header `X-Kepler-Client` o stessa origine, solo per mutazioni via cookie (`api.ts:253-270`), nessun token. Il login restituisce **anche** il token nel corpo (`api.ts:435`) e il client lo tiene in `memoryToken` (`apiClient.ts:87-112`, `AuthGate.tsx:42`): i due sistemi convivono, quindi il token resta esposto a XSS. Sessioni su SQLite con hash (`security.ts:592-670`). Test `p0p1p2.test.ts:93`. |
| 6 Provider | **PARZIALE** | Tre rami: Gemini (`llmStream.ts:1487`), Anthropic (`:1618`), OpenAI-compatibile per OpenAI/Ollama/vLLM (`:1727`). Stessi 12 strumenti (`:284-423`, `:442-570`). Allegati: max 4, immagini e testo (8000 caratteri) nei tre rami (`:1505`, `:1629`, `:1732`); PDF e binari scartati. **Difetto**: il ramo Anthropic scatta solo con `provider === 'anthropic'` o URL `anthropic.com` (`:259`, `:1622`), ma il tipo ammette `anthropic_compatible` (`shared/commandCenter.ts:808`): quella rotta finisce nel ramo OpenAI e fallisce. Rotte esterne senza streaming vero (`stream:false`, testo spezzato dopo), 4 giri di strumenti al massimo (`:106`). Ollama solo via `/chat/completions`. **Nessun test** chiama i rami HTTP (grep). |
| 6b Compattazione | **PARZIALE** | `compactConversationHistory` (`llmStream.ts:37-77`): ultimi 10 turni interi (3500 caratteri), i vecchi diventano una riga da 180 caratteri. Euristica, non riassunto del modello; i risultati degli strumenti non si conservano tra i turni. Test `p0p1p2.test.ts:214`. |
| 7 Solo Electron | **PARZIALE** | `window.yoji` serve a: WorkspaceBrowser (`views/WorkspaceBrowser.tsx:36`), OpenVSX (`OpenVsxCatalog.tsx:6`; la ricerca è `/desktop/tools/open-vsx`, servita dal worker Electron, `apiClient.ts:208`, `main/workspaceTools.ts`), Language Server (`WorkspaceEditorView.tsx:19`, `:83-84`, `:115-116`). Sul web c'è solo il ripiego `/workspace/code-intel` (`webParityRouter.ts:731`, test `p0p1p2.test.ts:336`): niente browser guidabile, niente OpenVSX, niente language server. |
| 8 Studio del repo e lezioni | **PARZIALE** | Lo studio (`brain/repoStudyEngine.ts`, deterministico, 600 file) parte solo da `POST /brain/repo-study` (`storeCatalogRouter.ts:572`); il webhook di push marca soltanto l'indice «stale» (`api.ts:~625`). Lezioni automatiche: dopo un pane completato con errori o test nel testo (`herdrLiveMonitor.ts:526-548`) e dopo una PR fusa (`api.ts:~705-735`, test `p0p1p2.test.ts:275`). Un test fallito in CI (`check_run failure`) dà solo un avviso, **nessuna lezione** (`api.ts:~745-765`). |
| 9 Test | **FATTO** | `agentManagerHelpers.test.ts:146` si aspetta «Kepler Workspace» e `agentManagerHelpers.ts:469` produce lo stesso nome (aggiornato in `0e31b27`); non l'ho eseguito. **359 file di test**: tutti Vitest, **0 con `node:test`**; 9 importano `node:assert` solo come libreria di asserzioni. Per area: `src` 265 (main 22, renderer 102, server 17, shared 124), `convex` 70, `scripts` 23, `post` 1. `vitest.config.ts` include solo `*.test.ts` (nessun `.test.tsx` esiste). Il piano di rilascio dice 3.427 test in 352 file (`docs/kepler-release-plan.md:26`): non riconciliato con 359. |
| 10 Persistenza e legacy | **PARZIALE** | Doppia: `store.ts:~455` legge il JSON e usa SQLite solo se il file manca; ogni salvataggio scrive il JSON (temp + rename, lock) e poi lo snapshot SQLite (`:~586-625`); SQLite tiene anche audit, turni, sessioni, macchine, studi del repo. `KEPLER_SQLITE_ONLY=true` toglie il JSON. Il nome `autcir-state.json` resta (`:441`). **Legacy non usato dal Command Center** (`src/renderer/src/App.tsx:5` monta solo `CommandCenterApp`): `convex/` (149 file, 70 test, ancora in vitest); l'interfaccia Yoji in `src/renderer/src/` (236 voci) con `main.tsx:29-37` che collega Convex per le viste tray/quick; `post/` (23 file, `vite.post.config.ts`, `fakeConvex.ts`); alias `mobile` e cartelle `private`, `site` in `vitest.config.ts` che non esistono; `scripts/oss*` (11 file) e `artifacts/`; nome `vdo` in `~/.vdo/worktrees` e negli script `vdo-*`. |

## P2

| # | Stato | Prova |
|---|---|---|
| 11 OIDC | **FATTO MA ROTTO** | Elenco provider GitHub/Google/Okta e `GET /auth/oidc/start/:provider` (`api.ts:342-383`) ma **nessuna rotta `/auth/oidc/callback`**: la stringa compare solo come `redirectUri` (`:368`); lo `state` in `oidcStates` (`:234`) non viene mai consumato. Il login OIDC non si completa. |
| 11b Inviti | **FATTO** | Creazione con scadenza, hash SHA-256, uso singolo (`api.ts:385-433`, `:854-897`, 410 se scaduto `:406`). Test `p0p1p2.test.ts:139-170`. |
| 11c 2FA / passkey | **MANCA** | Nessuna occorrenza di TOTP, WebAuthn o passkey in `src/server` e `src/shared`. |
| 12 Webhook, avvisi, tracce | **FATTO** | GitHub: firma HMAC obbligatoria, rifiuta se manca (`api.ts:586-607`), eventi push, PR, check, workflow (`:620-765`); test solo sulla PR fusa. Slack (webhook) e Linear (solo con `LINEAR_API_KEY`, solo critici o pane bloccato): `integrations/telemetryAndAlerts.ts:29-96`. Tracce: invio OTLP/HTTP a `/v1/traces` scritto a mano, non l'SDK OpenTelemetry, niente metriche né log (`:130-240`). |
| 13 Prova dal vivo | **PARZIALE** | Lo script esiste: `scripts/vdo-live-herdr.mjs` (descritto in `docs/vdo-team.md:19`, opzione `--mcp` in `docs/vdo-beta.md:41`). Non è in `package.json` né in `.github/workflows`. **Non lanciato**, come da mandato. |

## Cosa manca per ogni verticale

Le 12 verticali di Kepler (`src/server/brain/verticals.ts`) sono ruoli generici (architettura, backend, frontend, sicurezza, devops, database, qa, agenti, review, ux, documentazione, rilascio). Un agente riceve ruolo, memoria e strumenti (`missionContextMaterializer.ts`), ma **nessun controllo specifico dello stack** e nessuna memoria per repo letta prima di agire. Il guardiano di sicurezza (`governor/policyEngine.ts`) giudica le proposte, non i comandi che l'agente scrive nel pane: un `pkill` o un `rm -rf` passano.

| Verticale | Manca |
|---|---|
| Rust e Postgres | Profilo con `cargo fmt --check`, `clippy --all-targets -D warnings`, `cargo test -p <crate>`, test RLS e prova a vuoto delle migrazioni; coda con un solo comando pesante alla volta; blocco di migrazioni con numero duplicato o file già applicato modificato. Oggi `run_workspace_check` ammette solo `npm run …` e `git` (`llmStream.ts:272`). |
| Console Next | Profilo `bun`/Next con typecheck, build e Playwright su 11 misure (360, 390, 412, 768, 820, 1024, 1180, 940, 1280, 1440, 1920); confronto prima/dopo con lista «c'era / c'è». |
| Sicurezza | Filtro dei comandi del pane (niente `pkill` per nome, niente `rm -rf` fuori dal worktree, niente `ufw reload` senza prova), gitleaks prima del push, revisione a freddo in un contesto nuovo senza `checkout`. |
| Siti dei clienti | Collaudo dal dominio vero (301, font, `scrollWidth`, testi uguali al vecchio) e regola «mai ridisegnare senza il sì». |
| Social | Slot editoriali, giudice con soglia, approvazione legata al contenuto, prova del token di ogni canale. Kepler non ha niente di tutto questo. |
| Video | Coda dei render con `nice`, controllo disco e carico, versione fissata dello strumento. |
| Rilascio e produzione | Gate sulla copia `git archive`, un rilascio alla volta, controllo disco e backup del nodo, prova da browser dopo il rilascio, sveglia per ogni scadenza annunciata. Oggi l'unica garanzia sul parallelismo è `maxConcurrentRuns` per verticale (`verticals.ts:30-215`), senza guardare carico o disco. |

## Ordine dei lavori, con criterio verificabile

1. **Dispatch che avanza da solo.** Un test avvia un piano di due passi dipendenti con un Herdr finto: il secondo parte senza nuove chiamate; `:878` non rilancia un passo completato; `closedLoop.ts:513` non segna `completed` senza esecuzione. Criterio: test verde con `bun run test -- brain engine herdr`.
2. **Chiave del vault e sessione.** `daemon.ts` configura il file chiave; se non riesce, si ferma. Via il token nel corpo del login e `SameSite=Strict`. Criterio: test che avvia il demone senza variabile e apre un segreto sigillato dal server.
3. **Rotta OIDC di ritorno** con `state` consumato una volta sola e test con provider finto; oppure togliere i pulsanti. Criterio: nessun provider «configurato» che non completa il login.
4. **Herdr nativo.** Usare il socket per `agent wait` e gli eventi; `machine reconnect`; `reconcile` all'avvio. Criterio: un pane chiuso a mano viene visto in meno di 1 s senza `pane read`; riavvio del backend e stesso pane risponde (`vdo-live-herdr.mjs`, da mettere in `package.json`).
5. **Filtro dei comandi del pane e coda dei lavori pesanti** (carico, memoria, disco). Criterio: test che un `pkill -x python3` e un `rm -rf ~` vengono rifiutati e che con carico sopra soglia il lavoro aspetta.
6. **Profili di stack** (Rust e Postgres, Next, sito cliente) con i controlli della tabella. Criterio: per ciascuno, una missione di prova che fallisce se un controllo è rosso.
7. **Provider.** Correggere `anthropic_compatible`, test con `fetch` finto per i tre rami, streaming vero. Criterio: tre test verdi.
8. **Pulizia legacy** in una PR a parte: togliere `convex/`, `post/`, alias e cartelle fantasma; una sola persistenza. Criterio: `typecheck` e `test` verdi, conteggio dei file di test riconciliato con il piano di rilascio.
9. **Studio del repo e lezioni automatici** su push e su CI fallita. Criterio: un `check_run` fallito crea una voce di Brain (test).
10. **2FA/passkey, test dei webhook di check, OpenTelemetry con SDK.**

## Limiti di questa verifica

Niente è stato eseguito. Non so quindi se `herdr agent wait`, `pane read` e gli stati `done/idle` si comportano come il codice presume con la versione di Herdr installata. I numeri di riga con `~` sono approssimati a pochi righi.
