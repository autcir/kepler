# Kepler Orchestrator: architettura obiettivo, dicembre 2026

- **Stato:** obiettivo, non implementazione. Nessuna riga qui certifica che il componente esista.
- **Fonte:** il modello del titolare (12/12), il reverse di Antigravity 2.39 e il codice a `59ad2a6`.
- **Gate:** 26 dicembre 2026, elencato in fondo.
- **Diagrammi:** i cinque blocchi Mermaid del documento originale sono sorgente, non consegna. I
  diagrammi consegnati si generano con `archify` (regola del 12/12); nessun Mermaid a mano nei docs.

## Principio

L'Orchestrator decide, Rust autorizza, lo scheduler coordina, i worker eseguono, il verifier verifica e
il Brain apprende solo da evidenze approvate.

## 1. Cosa esiste, cosa è parziale, cosa manca

| Componente | Stato oggi | Dove |
|---|---|---|
| Orchestrator nella chat | parziale: il composer c'è, la voce in sidebar rimanda a `plugins/verticals` | `CommandCenterApp.tsx:223` |
| Sidebar con gli agenti | la vista esiste, la voce no | `CommandCenterApp.tsx:79`, `AgentsHubView.tsx:42` |
| Pool di agenti | esiste in Rust, ma il dispatch non lo legge | `agents/models.rs:12`, `dispatch.rs:64` |
| Team di progetto | manca: zero occorrenze di `team` in `crates/` e `migrations/` | assente |
| Versione del team per run | manca | assente |
| Project brain | parziale: `decisions`/`lessons` per progetto, `memories` senza stato né versione | `brain/models.rs:8`, `migrations/0002:24` |
| Organization brain | esiste, con progetto opzionale | `migrations/0006` |
| Coda durevole | parziale: `workflow_executions` ha attempt, idempotenza e approvazione; i task no | `migrations/0002:87` |
| Attempt e lease per task | manca: `tasks` non ha attempt né lease | `migrations/0002:11` |
| Policy engine | manca | assente |
| Tool gateway | manca: solo allow/deny sull'agente, non applicati dal control plane | `agents/models.rs` |
| Sandbox | parziale: flag del CLI (`--sandbox workspace-write`), nessun gVisor | `agent-adapters/src/lib.rs:311` |
| Review indipendente | esiste, ma il reviewer è una stringa scelta da env | `task_reviews`, `dispatch.rs:224` |
| Costi | parziale: `cost.rs` c'è, `config/prices.yaml` è vuoto | `swarm-engine/src/cost.rs` |
| Telemetria | parziale: `tracing`, non OpenTelemetry | `bin/kepler-api.rs:5` |
| Audit | parziale: `events` append-only, senza catena di hash | `migrations/0002:35` |
| Desktop → Rust | manca: il desktop gira su Express e JSON locale | `commandCenterWorker.ts:42` |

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

- [ ] `0017_create_project_teams.sql`: `project_teams`, `team_versions`, `team_members`,
  `runs.team_version_id`, `task_attempts`.
- [ ] API del team e del roster; il progetto nasce col suo team.
- [ ] Il dispatch risolve il membro; `runtime/model` resta il ripiego.
- [ ] Il reviewer è un ruolo della versione; `KEPLER_REVIEW_MODEL` resta il ripiego.
- [ ] Il desktop passa dal control plane per i domini; il BFF non dispatcha più.
- [ ] Un solo dispatcher: `herdrRouter` si ritira o diventa un client.

### P1, dopo il 26 dicembre

- [ ] Coda durevole per i task con lease e heartbeat.
- [ ] Policy engine e tool gateway.
- [ ] Sandbox dei worker.
- [ ] Budget atomico e costi in centesimi.
- [ ] OpenTelemetry e audit con catena di hash.
- [ ] `memories` con stato, versione e revisore.

### P2

- [ ] UI completa, accessibilità, responsive.
- [ ] Export dei diagrammi archify.

## 7. Cosa questo documento non copre

- Il trasporto desktop → Rust è nominato, non progettato: serve la sessione locale e la decisione su
  chi tiene il token.
- Il sandbox gVisor non è dimensionato: costo e compatibilità con i CLI vanno misurati.
- I provider LLM non sono chiamati dal control plane: li chiama il CLI. Il nodo "LLM Providers" del
  documento originale va tolto o messo dietro il runtime.
- Il team multi-progetto resta fuori: qui un progetto ha un team. Se serve un team che possiede più
  progetti, cambia la chiave di `project_teams`.

## Riferimenti

- `docs/decisions/0013-orchestrator-chat-is-the-home.md`
- `docs/decisions/0015-project-team-and-run-pinning.md`
- `docs/ablations/0003-team-and-two-backends.md`
- `docs/architecture/antigravity-2.39-desktop.md`, `antigravity-swarm-plugin.md`
- `ARCHITECTURE.md`
