# Elenco delle funzioni di Kepler (5 dicembre 2026)

Questo elenco è la regola numero uno del ridisegno: **nessuna riga di questo file può sparire**. Si può spostare, raggruppare o rinominare in modo più chiaro. Ogni spostamento va scritto in una tabella «c'era, dov'è ora» nel piano. I testi tra virgolette sono quelli che oggi si vedono sullo schermo.

Fonte: `src/renderer/src/command-center/` (il solo guscio vivo: `App.tsx` mostra solo `CommandCenterApp`). I file nella cartella `src/renderer/src/` fuori da `command-center/` (Inbox.tsx, CalendarView.tsx, Agents.tsx e simili) sono resti dell'app di origine, non raggiungibili da `App.tsx`: non fanno parte dell'elenco e non vanno ridisegnati.

Il tema della finestra si imposta con l'attributo `data-cc-theme` sulla radice `.cc-root`. Colore e carattere vengono solo dalle variabili `--cc-*` di `commandCenter.css`.

## 0. Guscio e scorciatoie

- Tre colonne: barra sinistra (larghezza regolabile, tastiera: Home, End, frecce), centro, pannello destro (larghezza regolabile, stessa tastiera).
- Barra in alto (`KeplerTopBar`): «Expand left sidebar», «Back to Agent Manager», «Agents», editor di codice, diagnostica Herdr e runner SSH, terminale dell'agente, browser di anteprima, pannello «Review, Agents & Brain».
- Scorciatoie: Ctrl o Cmd + B barra sinistra, Ctrl o Cmd + . (o \) pannello destro, Ctrl o Cmd + J terminale, Ctrl o Cmd + Maiusc + T temi, Ctrl o Cmd + Maiusc + N nuova conversazione, Ctrl o Cmd + K palette dei comandi.
- Palette dei comandi: «Command Palette», cerca tra le 17 viste e tra i 12 temi («Theme: nome»), Esc chiude.
- Avviso a comparsa (toast) di 4 secondi per ogni esito.
- Stato di avvio: «Connecting to your workspace…», errore «Cannot connect to the Kepler workspace» con «Retry Connection».
- Aggiornamento automatico verificato dell'app desktop (si accende in «GitHub & Docker»), con avviso «Restart when ready».

## 1. Accesso (`AuthGate`)

- Modalità desktop: apre da solo il workspace locale con la sessione del sistema.
- Modalità web: «Sign In» con e-mail e password; primo avvio «Initialize Workspace & Sign In» («Organization Name», «Full Name», «Email», password di almeno 10 caratteri); ingresso con «Invite Token» a uso singolo; «Or continue with Enterprise SSO».
- Selettore del tema già nella schermata di accesso.

## 2. Barra sinistra (`KeplerLeftSidebar`)

- Marchio Kepler: avvia una nuova missione.
- «Filter»: cerca tra conversazioni e workspace.
- «Collapse left sidebar» (Cmd+B).
- «Inbox» con contatore di ciò che aspetta una persona.
- «Start conversation».
- «Workspaces»: albero dei workspace, «Add workspace» (collega una cartella, clona da GitHub o crea un workspace nuovo). Sotto ogni workspace le conversazioni recenti: «See all (n)», rinomina, «Fork conversation», «Delete conversation», «No conversations» se vuoto.
- «Playground»: la griglia parallela, con contatore degli agenti vivi.
- «Agents»: sezione richiudibile con i primi 6 agenti e le verticali («All n verticals» / «Show less»), pulsante «Create or verticalize agent».
- «Settings & Back Office» (richiudibile): «Herdr CLIs», «Workspace Files», «Verticals», «Agent Fleet», «Repositories», «Tasks», «Runs», «Approvals», «Documents», «Governance», «Governor», «Integrations», «Overview».
- In basso: «Repo Study & Lessons», «Brain», «IDE Store», «Workflows», «Settings».
- Piede: iniziali e nome dell'utente, «Themes», «Sign out» (solo nella versione web).
- Stato delle sezioni aperte o chiuse ricordato (`workspaceLayout.ts`).

## 3. Agent Manager: conversazione e missione (`MissionControlView`, `AntigravityThreadView`, `AntigravityComposer`)

- Nuova conversazione vuota e conversazione attiva con risposta in streaming («Streaming»), pensiero in corso, strumenti usati, artefatti.
- Compositore: «Ask anything, @ to mention, / for workflows…», «Add context or actions», «Attach file», «Stop response», «Send» (Cmd+Invio).
- Menu azioni rapide («Quick DevOps Actions»): «Spawn 3-Agent Squad», «Run Live Capability Probe», «Assign Permanent Mandate», «Create Specialized Agent», «Browse / Slash Workflows».
- «Execution Mode»: «Make a plan» o «Run directly».
- Scelta del modello («Select AI model», «Mid-chat»), del motore Herdr («Execution Fabric»), dell'agente su misura, della verticale specialista.
- «Dynamic Context Stack»: skill, server MCP, plugin e buone pratiche attivi per turno; «Open IDE Store»; «Analyze repo patterns into Central Brain».
- Piano della missione: corsie parallele («Parallel DAG Swimlanes»), passi con stato.
- Per ogni passo: commento per guidare l'agente («Steer»), «Dispatch this step to Herdr CLI», annulla una modifica dal checkpoint («Undo this edit from Time-Travel Checkpoint»).
- Proposta di lezione al Brain a fine passo: «Save Lesson / Best Practice», categoria «Best Practice» o «Lesson Learned», «Dismiss».
- «Reprompt with another model or specialist» (modelli, agenti su misura, verticali).
- Errore con «Dismiss error».
- «Awaiting Policy Authorization»: richiesta di autorizzazione per operazioni protette, con approva e rifiuta.
- «MCP tools for this mission»: nome della variabile del token (mai il valore), «MCP approval».
- Card della missione: «Verification & Brain Memory».
- Cassetto del terminale (Cmd+J): schede dei terminali, tasti dell'agente, invio di un prompt al pannello attivo, «Close Worktree», messaggio di commit del worktree, ridimensionamento in altezza.

## 4. Inbox (centro: «Inbox»)

- «n item(s) waiting for human review or policy authorization» oppure «All caught up».
- «Awaiting Policy Authorization»: missioni con cancello aperto, «Open», approva e rifiuta se hai il permesso.
- «Refresh».

## 5. Playground (griglia parallela)

- «Parallel Multi-Agent Grid»: agenti specialisti su terminali Herdr persistenti.
- «Spawn 3-Agent Squad», «Stop All (n)», scelta verticale e motore per un nuovo pannello, prompt iniziale, «Broadcast prompt to all active Herdr panes».
- «Brain Plan to Multi-CLI Router»: scelta di un piano del Brain da distribuire ai motori.
- «No parallel CLI agents running yet» come stato vuoto.

## 6. Herdr CLIs (centro)

- «Herdr Multi-CLI Execution Fabric»: stato dell'installazione di Herdr e catalogo dei 13 motori da riga di comando.
- «Runtime & Persistence Semantics».

## 7. Pannello destro (`KeplerRightSidebar`, Cmd+.)

Quattro schede: «Review», «Agents», «Brain», «Skills». Chiusura con «Close side panel».

- «Review» (`AgentManagerInspector`), sezioni: «Review» (documenti artefatto con commenti, «Browser evidence», «Latest Collected Evidence», «Observed Git state»), «Live Caps» (sonda delle capacità), «Models» (route del modello, endpoint vLLM o SGLang remoto, collettore OpenTelemetry), «Mandates» (mandato permanente su un repository, intervallo, tetto di costo), «Daemon» (PID, tick, registro di idempotenza).
- «Agents»: «Reconcile live Herdr panes», «Squad», «Spawn Herdr Agent Pane» (verticale, motore, macchina di esecuzione, persona), «Broadcast to all panes», per pannello: apri terminale, «Capture», «Evidence», «Stop pane». «Current Activity», «Runtime», «Branch», «New Agent», «Verticalize», «Open Parallel Multi-Pane Grid». «Git Worktrees» con creazione di un worktree isolato. «Budget Usage».
- «Brain»: «Project Scope», «Repository», «Open in Code Editor», «Tool Activity», «Brain Memory» (nuova regola con titolo e contenuto), «Tasks» (nuovo compito), «Model Router» (rimanda a Governor), «Pending Approvals» con «Approve» e «Reject».
- «Skills»: «Installed Skills», «Ready to Install», «Capability Tool Gates», «Live Engines», «MCP Discovered Tools» con ricerca nel registro MCP.

## 8. Brain (`BrainView`)

- «Project Context» (rilevato dalla richiesta o scelto), sessione («New Session», cancella la sessione attiva), verticali e memoria usate.
- «Orchestration Mode»: classificazione automatica System 1, 2, 3.
- «Delivery Gate», annulla i passi in corso.
- «Attach Verifiable Evidence»: tipo (test, pull request, commit, CI/CD, scansione di sicurezza, prova nel registro, verifica manuale), passo di destinazione, titolo, riepilogo, URL.
- «Record Structured Collaboration Artifact»: passaggio di consegne, riscontro, decisione di architettura, modifica del codice, commento di revisione, rapporto di completamento.
- «Prepare GitHub delivery»: repository, ramo spinto, commit rivisto, «Approve commit», «Create pull request».
- «Linked Human Approval», «Scheduler & Model Router», «Project Intelligence Provenance», «Active Project Scope».
- Stati vuoti: «No active orchestration plan», «No handoff artifacts recorded yet.».

## 9. Governor (`GovernorView`)

- «Engineering Governor & Autonomous Operations».
- «Propose Governed Decision»: titolo, responsabilità, proponente, ambito, rischio, priorità e limite di spesa, obiettivo.
- Obiezioni di una verticale: categoria (architettura, sicurezza, qualità, policy, prestazioni), gravità, azione correttiva.
- Miglioramento di una skill: slug, nome, contenuto di `SKILL.md`, versione, motivo.
- Registro delle capacità: strumento, ambito, effetti collaterali, rischio, cancello.
- Politica «Inkling-2-Mini» e modello principale: endpoint vLLM o SGLang, ID del modello, parser delle chiamate, «Save Route».
- «Benchmark Task» con stato e punteggio.
- «Continuous Engineering & SBOM»: «Generate CycloneDX 1.5 SBOM & Audit», OSV-Scanner, Trivy, automazione delle dipendenze, tabella pacchetti.
- Tracce di esecuzione (OpenTelemetry): ora, traccia, componente, operazione, durata.

## 10. Overview (`OverviewView`)

- «Operational Command Overview» con «Refresh».
- Contatori: «Active Projects», «Open Tasks», «Agent Runs», «PRs to Review», «Pending Approvals», «Active Incidents».
- Pannelli: «Control Plane & Integration Health», «Human Approvals Queue», «Active Incidents & Blocked Work», «Pull Requests Requiring Review», «Deployments & CI/CD Workflows», «Recent Agent Runs», «Recent Audit Activity».
- Azioni rapide: nuovo progetto, nuovo repository, nuovo compito, approvazioni.

## 11. Progetti e repository (`ProjectsReposView`, `ProjectIntelligencePanel`)

- «Project Space»: «Create Project» (nome, chiave, ambiente produzione, staging o sviluppo, descrizione), tabella (nome, repository, compiti aperti, stato), elimina progetto.
- Azioni sul progetto: «Start agent mission», «Open Brain», «Open workflows».
- Documenti, membri del team (assegna e rimuovi), compiti del progetto.
- «Repositories & Code Intelligence»: collega un repository GitHub (owner/repo o URL) a un progetto, tabella (ramo, PR aperte, stato di sincronizzazione), indicizzazione incrementale, scollega.
- Telemetria GitHub in sola lettura: pull request, commit, esecuzioni di GitHub Actions, rami, issue, release.
- Indice del progetto: file indicizzati, simboli AST, endpoint API, schemi dati, suite di test, debito e sicurezza, mappa dell'architettura, verticali competenti, dipendenze, documenti del repository.

## 12. Compiti (`TasksView`)

- «Engineering Tasks» con filtro per progetto.
- Nuovo compito: titolo, progetto, descrizione e criteri di accettazione, repository, priorità e stato, assegnatario umano, agente AI, scadenza, pull request collegata, motivo del blocco e da chi.
- Tabella (titolo, stato, priorità, assegnatario), dettaglio, prove allegate, «Event History», elimina.

## 13. Agenti ed esecuzioni (`AgentsRunsView`)

- «Agents Registry & Supervision»: registra un agente (nome, provider, ruolo, modello, capacità, strumenti, verticali), tabella (provider, adattatore, stato, esecuzioni, costo), rimuovi.
- «Runs & Execution Supervision»: invia un'esecuzione (agente, repository, compito, ramo, obiettivo), «Dispatch to Runtime», tabella, «Event Stream» e «Logs» per esecuzione.

## 14. Verticali (`VerticalsView`)

- Registra una verticale (nome, codice, missione, strumenti autorizzati, parole di instradamento).
- Ricerca, schede «Overview», «Rules & Tools», «Agents & Plans».
- Stato operativo attivo o in pausa, «Max Concurrent Runs», «Max Cost / Run (USD)», criteri di completamento, regole di escalation, istruzioni operative.
- Studio dell'agente e della verticale (`AgentVerticalizerModal`): crea un agente (provider Herdr, Claude Code, Codex, OpenHands, MCP, ruolo, profilo del modello, verticale, ambito) con avvio immediato di un pannello; crea o modifica una verticale (motore Herdr, parole chiave, veto in revisione).

## 15. Approvazioni e incidenti (`ApprovalsInboxView`)

- «Approvals & Active Incidents»: richiesta di approvazione (titolo, risorsa, tipo, rischio, contesto tecnico, ragioni e ritorno indietro), approva o rifiuta con nota.
- «Declare Incident»: titolo, gravità SEV-1 a SEV-4, impatto, riepilogo; stati «Open», «Investigating», «Mitigated», «Resolved».
- «Team Inbox & Operational Alerts» con filtro per progetto, «Inbox is clear».

## 16. Knowledge e governance (`DocumentsGovernanceView`)

- «Knowledge & Central Brain Memory»: voci di memoria (10 categorie, stato, ambito, verticale e fonte, contenuto con redazione automatica dei segreti), filtro per tipo.
- Documenti: titolo, categoria (runbook, rapporto di incidente, note di rilascio, lista di controllo, repository Git), progetto, URL canonico, contenuto Markdown; lettura e modifica.
- «Team, Integrations, Model Router & Governance»: membri (nome, e-mail, password iniziale, ruolo RBAC, ultimo accesso), inviti con token a uso singolo, integrazioni, route dei modelli (provider, complessità, costo e latenza, ripiego), politiche, limiti di budget (organizzazione, progetto, agente), registro di audit a catena SHA-256 con redazione dei segreti.

## 17. Editor, GitHub e Docker, browser

- «Workspace Files» (`WorkspaceEditorView`): esplora file, cerca nel progetto, nuovo file, schede aperte, «Save» (Ctrl+S, rifiuta se il file è cambiato su disco), «Reload», diagnostica del server di linguaggio, vai alla definizione (F12), suggerimenti, azioni dei plugin IDE, «Git diff» (indice e albero di lavoro), «Stage current file», «Commit», «Push branch», «Open GitHub pull request», «Clone GitHub repo», «Ask an agent», terminale di progetto (task `dev`, `test`, `build`, Docker Compose, «Stop task»).
- «GitHub & Docker» (`WorkspaceToolsView`): repository, pull request, issue, Actions, aggiornamenti dell'app («Check for updates»), contenitori Docker e «Logs». Solo nell'app desktop.
- «Kepler Browser» (`WorkspaceBrowser`): barra dell'indirizzo, indietro, avanti, ricarica, accesso dell'agente («Attach selection», «Copy MCP configuration», «Attach browser tools», «Record screenshot only»), anteprima live con note per l'agente (elemento o area, correzione visiva o UX), esito «Passed» o «Failed».

## 18. Workflows (`WorkflowsView`, n8n)

- «Workflow workspace»: scelta del progetto, «Saved workflows», «New workflow», «Create from n8n».
- Editor a grafo: «Node library», «Properties», collegamento fra nodi, annulla e ripeti, «Arrange», «Grid», «Validate».
- «Save draft», «Publish», «Run draft sample» (JSON di prova), «Verify test», «Approve and publish tested version».
- Bozza da un flusso n8n collegato: «Build proposal», «Review n8n draft», «Open in n8n».
- Esecuzione manuale con JSON in ingresso, agganciata a una missione Herdr, esecuzione pianificata (intervallo in minuti, «Disable schedule»).
- «Execution history», «Execution log», «Cancel run», «Send output to linked mission».
- «Brain collaboration»: «Ask Brain», «Open Brain».

## 19. IDE Store, Themes, Repo Study

- «IDE Store»: schede «Themes», «Skills», «MCP Servers», «Plugins», «Tool Policies». Ricerca, cataloghi curati («Curated Engineering Blueprints», «Curated Developer MCP Catalog», «Curated Developer Plugins»), nuova skill (nome, descrizione), nuovo server MCP (HTTPS in streaming o comando locale, categoria, chiave cifrata, «Probe connection»), politiche «Allow», «Approval Gate», «Block». Catalogo Open VSX.
- «Workspace Themes» (`ThemeStudioView`): 12 temi (9 scuri, 3 chiari: Claude Editorial, Catppuccin Latte, Antigravity Studio), ricerca, filtri «Kepler & Antigravity», «Omarchy IDE», «Editorial», anteprima dei token semantici. Il tema scelto resta salvato (`autcir_theme_id`).
- «Repo Study & Lessons» (`RepoStudyKnowledgeHub`): studia il checkout locale o un repository GitHub, arricchimento opzionale con analisi dell'architettura, rapporti salvati con linguaggi e stack. Libreria delle buone pratiche e lezioni del Brain: filtro per tipo (buona pratica, lezione, architettura, guardia di sicurezza, convenzione), ricerca, «Add Rule / Lesson».

## 20. Avvio e diagnostica

- «Workspace setup and CLI readiness» (`WorkspaceOnboardingModal`): «Attach Local», «Clone GitHub», «New Workspace», nome e descrizione condivisa col Brain.
- Diagnostica del runtime (`HerdrSetupBanner`): database, SSE in tempo reale, LLM del Brain, tessuto Herdr, chiave master del vault, pool MCP stdio; «Add SSH Runner» (etichetta, host, utente, porta); collega un altro repository locale.
