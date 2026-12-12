# Kepler Orchestrator: architettura obiettivo, dicembre 2026

- **Stato:** obiettivo, non implementazione. Nessuna riga qui certifica che il componente esista.
- **Fonte:** il modello del titolare (12/12), il reverse di Antigravity 2.39 e il codice a `59ad2a6`.
- **Correzioni:** sei, applicate il 12/12 su rami di lavoro e riassunte nella tabella dopo il principio.
- **Gate:** 26 dicembre 2026, elencato in fondo.
- **Diagrammi:** i cinque blocchi Mermaid del documento originale sono sorgente, non consegna. I
  diagrammi consegnati si generano con `archify` (regola del 12/12); nessun Mermaid a mano nei docs.

## Principio

L'Orchestrator decide, Rust autorizza, lo scheduler coordina, i worker eseguono, il verifier verifica e
il Brain apprende solo da evidenze approvate.

## Correzioni applicate (12 dicembre)

La revisione del 12/12 (`docs/ablations/0003-team-and-two-backends.md` §8) ha trovato sei cose da
cambiare. Sono su `main` dal 12/12 con la PR `#63` (merge `c146cdc`). La tabella dice cosa è cambiato
e dove vive la correzione.

| # | Cosa diceva questo documento | Cosa cambia | Dove |
|---|---|---|---|
| T1 | L'ERD creava `ORGANIZATION_BRAIN` e `PROJECT_BRAIN` come tabelle nuove | Restano i tre archivi che esistono. `memories` prende `status`, `version` e `reviewer`, e la ricerca legge per difetto solo le memorie approvate. Nessuna tabella brain nuova | `main`, `migrations/0019` |
| T2 | `budget_limit` e `budget_reserved` erano `float` | Centesimi interi: `budget_limit_cents` nel roster e `budget_reserved_cents` sul run. Un budget che blocca il dispatch non può essere un `float` | `main`, `migrations/0017` |
| T3 | Il target non aveva un percorso dalla chat Electron a Rust | `POST /api/v1/desktop/session` apre la sessione locale e `GET /api/v1/projects/{id}/brain/search` legge il cervello del progetto dal control plane. Senza control plane configurato la risposta è `501` | `main`, `desktop/src/server` |
| T4 | L'ERD lasciava un progetto senza team (`PROJECT_TEAM` opzionale) | Il progetto nasce col suo team e il vincolo è obbligatorio: senza roster il dispatch non ha nessuno da nominare | `main`, `migrations/0017` |
| T5 | La coda durevole era disegnata come se non ci fosse niente | `workflow_executions` ha già attempt, idempotenza e approvazione. Manca il livello task: `task_attempts` con lease e heartbeat | `main`, `migrations/0018` |
| T6 | «LLM Providers» era una dipendenza del control plane | Il nodo esce dal target. Il provider lo chiama il CLI runtime, non il control plane. Non c'è nessun client da scrivere | questo documento |

Anche la UI è su `main`: la voce `Agents` è in `NAV_ITEMS`, `Orchestrator` porta alla chat, e la
scheda `Teams` mostra il roster del progetto con gli importi in centesimi.

## 1. Cosa esiste, cosa è parziale, cosa manca

| Componente | Stato oggi | Dove |
|---|---|---|
| Orchestrator nella chat | fatto: la voce in sidebar porta alla chat, dove vive il composer | `CommandCenterApp.tsx:233` |
| Sidebar con gli agenti | fatto: `Agents` è in `NAV_ITEMS` e apre la vista degli agenti | `CommandCenterApp.tsx:84`, `AgentsHubView.tsx:42` |
| Pool di agenti | fatto: il dispatch risolve il membro della versione e da lì runtime, modello e tool | `dispatch.rs`, `teams/store.rs` |
| Team di progetto | esiste: `project_teams`, `team_versions` e `team_members`; il progetto nasce col suo team | `migrations/0017` |
| Versione del team per run | esiste: `runs.team_version_id` fissato al dispatch, il run non legge una versione successiva | `migrations/0017` |
| Project brain | parziale: `decisions`/`lessons` e `memories` con stato, versione e revisore; la vista Brain legge ancora il JSON locale | `migrations/0019`, `desktop/src/server/brain` |
| Organization brain | esiste, con progetto opzionale | `migrations/0006` |
| Coda durevole | parziale: `workflow_executions` ha attempt, idempotenza e approvazione; i task hanno `task_attempts`, senza rinnovo del lease | `migrations/0018` |
| Attempt e lease per task | esiste: `task_attempts` con lease di un'ora e heartbeat; `expired()` non ha ancora un giro che lo chiama | `migrations/0018`, `swarm/attempts.rs` |
| Policy engine | manca | assente |
| Tool gateway | manca: solo allow/deny sull'agente, non applicati dal control plane | `agents/models.rs` |
| Sandbox | parziale: flag del CLI (`--sandbox workspace-write`), nessun gVisor | `agent-adapters/src/lib.rs:311` |
| Review indipendente | esiste: il reviewer è un ruolo della versione, `task_reviews.reviewer_member_id`; l'env resta il ripiego | `task_reviews`, `dispatch.rs` |
| Costi | parziale: `cost.rs` c'è, `config/prices.yaml` è vuoto | `swarm-engine/src/cost.rs` |
| Telemetria | parziale: `tracing`, non OpenTelemetry | `bin/kepler-api.rs:5` |
| Audit | parziale: `events` append-only, senza catena di hash | `migrations/0002:35` |
| Desktop → Rust | parziale: cervello del progetto e team passano dal control plane; progetti, run e agenti restano sul BFF Express | `commandCenterWorker.ts:42`, `desktop/src/server/controlPlane.ts` |

## 2. Modello dati

Il pool resta dell'organizzazione. Il team appartiene al progetto e ogni run ne fissa una versione.

- `agent_registrations`: il pool. Runtime, comando, argomenti, tool, modello, abilitato. Nessun
  `project_id` usato dal dispatch.
- `project_teams`: uno per progetto, creato col progetto. `current_version`.
- `team_versions`: immutabile. Una modifica al roster crea la versione successiva.
- `team_members`: righe della versione. `agent_id`, `role` (`coordinator`, `worker`, `reviewer`,
  `monitor`), `vertical`, `budget_limit_cents`.
- `runs.team_version_id`: fissato al dispatch. Un run non vede mai un cambio di roster.
- `tasks` + `task_attempts`: tentativo, worker, lease, heartbeat, esito. Il lease scade e il task
  torna disponibile.
- `task_reviews.reviewer_member_id`: il membro che ha revisionato; `reviewer` testuale resta come
  ripiego per un agente non registrato.
- Memoria: `decisions` e `lessons` per progetto, `memories` per progetto e agente,
  `organization_brain_entries` per organizzazione con progetto opzionale. **Nessuna tabella nuova.**
- Soldi: `budget_limit_cents` e `budget_reserved_cents` interi. Un budget che blocca il dispatch non
  può essere un `float`.

## 3. Percorso di un ordine

1. Il desktop apre una sessione locale con il control plane (`POST /api/v1/desktop/session`).
2. La chat manda l'ordine a Rust. Un solo dispatcher: il BFF del desktop non ne ha uno suo.
3. Rust valida l'ordine e legge la versione del team del progetto.
4. Legge il contesto dal project brain e le policy dall'organization brain.
5. Il policy engine autorizza; il budget viene riservato in modo atomico.
6. Lo scheduler mette i task in coda; un worker prende il lease e avvia il runtime.
7. Il worker produce output, commit ed evidenze.
8. Il verifier esegue i test; il reviewer della versione dà il verdetto.
9. Solo con evidenze approvate Rust scrive la lezione nel project brain e risponde nello stesso thread.

## 4. Sicurezza

- Nessun agente accede a un progetto o a un'organizzazione che non gli appartiene.
- Ogni chiamata a un tool passa dal tool gateway.
- I segreti non entrano nei prompt né nei log.
- I worker girano in un ambiente isolato.
- Le operazioni critiche chiedono approvazione umana.
- Solo il control plane Rust dispatcha.
- Ogni operazione rilevante produce un evento verificabile.

Oggi sono veri il primo, il sesto solo sul percorso Rust, e l'ultimo in parte. Gli altri sono obiettivo.

## 5. Affidabilità: i dieci test

| Test | Oggi |
|---|---|
| Crash dell'API durante un run | non coperto |
| Dispatch duplicato | idempotenza solo nei workflow, non nei task |
| Worker concorrenti | lease esclusivo assente |
| Timeout del worker | watchdog di silenzio presente |
| Rate limit del provider | backoff non verificato |
| Overflow degli eventi | `events` durevole, stream no |
| Database non disponibile | nessuna prova |
| Accesso cross-project | guard presente, test presente |
| Tool non autorizzato | non applicato dal control plane |
| Budget esaurito | il floor non blocca un prezzo ignoto |

## 6. Gate

### P0, prima del 26 dicembre

- [x] `0017_create_project_teams.sql`: `project_teams`, `team_versions`,
  `team_members`, `runs.team_version_id`, `budget_reserved_cents`.
- [x] `0018_create_task_attempts.sql`: `task_attempts` con lease e heartbeat e
  `task_reviews.reviewer_member_id`.
- [x] API del team e del roster; il progetto nasce col suo team.
- [x] Il dispatch risolve il membro; `runtime/model` resta il ripiego.
- [x] Il reviewer è un ruolo della versione; `KEPLER_REVIEW_MODEL` resta il ripiego.
- [ ] Il desktop passa dal control plane per tutti i domini: brain e team ci passano già; il BFF
  non dispatcha più e gli altri domini restano aperti.
- [ ] Un solo dispatcher: `herdrRouter` si ritira o diventa un client.

### P1, dopo il 26 dicembre

- [x] Attempt per i task con lease e heartbeat; il rinnovo del lease durante il worker è un TODO.
- [ ] Policy engine e tool gateway.
- [ ] Sandbox dei worker.
- [ ] Budget atomico; i campi sono già in centesimi.
- [ ] OpenTelemetry e audit con catena di hash.
- [x] `memories` con stato, versione e revisore: `0019`, ricerca solo approvate.

### P2

- [ ] UI completa, accessibilità, responsive.
- [ ] Export dei diagrammi archify.

## 7. Cosa questo documento non copre

- Il trasporto desktop → Rust esiste per il cervello del progetto e per il team. Resta da decidere
  chi tiene il token e da portare gli altri domini: progetti, run e agenti parlano ancora col BFF.
- Il sandbox gVisor non è dimensionato: costo e compatibilità con i CLI vanno misurati.
- I provider LLM non sono chiamati dal control plane: li chiama il CLI. Il nodo «LLM Providers» del
  documento originale è stato tolto (T6), e non c'è nessun client da scrivere.
- Il team multi-progetto resta fuori: qui un progetto ha un team. Se serve un team che possiede più
  progetti, cambia la chiave di `project_teams`.

## Riferimenti

- `docs/decisions/0013-orchestrator-chat-is-the-home.md`
- `docs/decisions/0015-project-team-and-run-pinning.md`
- `docs/ablations/0003-team-and-two-backends.md`
- `docs/architecture/antigravity-2.39-desktop.md`, `antigravity-swarm-plugin.md`
- `ARCHITECTURE.md`
