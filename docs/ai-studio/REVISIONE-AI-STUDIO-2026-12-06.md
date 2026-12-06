# Revisione dei due commit di Google AI Studio (6 dicembre 2026)

Ramo: `lavoro/revisione-ai-studio`, partito da `568c9b6` (main). Commit esaminati:

- `8fe1501` feat(ui): implement design token system and UI components
- `362dfa3` refactor(ui): update styles and project dependencies

Verdetto: **la grafica è un passo avanti, il "refactor" ha rotto quattro cose che i test
prendevano.** Ho ripristinato traduzioni, cataloghi, chiave salvata e impianto pnpm con sei
commit piccoli. Dopo le correzioni il ramo non introduce nessun test rosso nuovo: 181 rossi
contro 182 della base, tutti già presenti su main in questa macchina. Non ho fuso niente.

## 1. Cosa è cambiato

`git show --stat`:

| Commit | File | Righe | Cosa fa |
|---|---|---|---|
| `8fe1501` | 33 | +7224 / -3119 | Aggiunge la scala di token in `commandCenter.css` (spazi, raggi, testo, movimento), `components/UiStates.tsx` (scheletri, vuoti, errori, filtri, fogli laterali), `uiPrimitives.ts` con test, e riscrive `CommandPalette`, barra sinistra, barra destra e quasi tutte le viste. |
| `362dfa3` | 41 | +1625 / -1738 | Ritocca i colori di due temi chiari, riduce `keplerIde.css` di circa 650 righe, e tocca file fuori dall'interfaccia: `package.json`, `.nvmrc`, `pnpm-workspace.yaml`, `.env.example`, i due `tsconfig`, `vite.web.config.ts` e otto moduli `src/shared/*`. |

I file dell'interfaccia sono quelli dichiarati dal brief (`src/renderer/src/command-center/`).
Le modifiche fuori dall'interfaccia sono la parte pericolosa: `src/shared/i18n/locales/index.ts`
è stato sostituito con cataloghi vuoti, `src/shared/storeCatalog.ts` con cataloghi inventati,
`package.json` è passato da pnpm a npm e da Node 24 a Node 22.

## 2. Niente funzioni perse

Confronto `568c9b6` (prima) contro `362dfa3` più le mie correzioni (dopo). Tutte le 17 voci di
`NAV_ITEMS`, le quattro schede del pannello destro e le scorciatoie (`Ctrl/Cmd + K`, `B`, `.`,
`J`, `Shift+T`, `Shift+N`) sono ancora raggiungibili. Le viste non sono state tolte: sono state
riscritte.

| Area | Prima | Adesso |
|---|---|---|
| Guscio e scorciatoie | tre colonne, palette con 17 viste e 12 temi | uguale; la palette aggiunge progetti, repository, conversazioni e 11 azioni rapide. `Command Palette` resta come `aria-label` (`CommandPalette.tsx:327`), non come titolo visibile |
| Accesso (`AuthGate`) | desktop automatico, `Sign In`, `Initialize Workspace & Sign In`, invito, SSO, tema | uguale (`AuthGate.tsx:90-222`) |
| Barra sinistra | filtro, `Collapse left sidebar`, inbox, conversazioni con rinomina/fork/elimina, playground, agenti, back office, piede | uguale, con nomi più espliciti: `Filter conversations`, `Collapse sidebar to icons`, `No conversations yet`; aggiunge `Specialists` e rende visibili `Pin`, `Rename`, `Fork`, `Delete` |
| Agent Manager e compositore | risposta in streaming, compositore, azioni rapide, mode, modello, motore, agente, verticale, contesto dinamico, piano, `Steer`, `Dispatch`, lezione al Brain, errori, autorizzazioni MCP, terminale | uguale; il compositore è a due righe e conserva `Select AI model`, `Execution Fabric`, `Dynamic Context Stack`, `Attach`, `Stop response`, `Send` (`AntigravityComposer.tsx:466-1143`) |
| Inbox | elementi in attesa, `Open`, approva/rifiuta, `Refresh`, `All caught up` | uguale, con stati vuoti ed errori condivisi |
| Playground | griglia multi-agente, squadra, stop, broadcast, piano Brain | uguale |
| Herdr CLIs | stato Herdr, 13 motori, semantica runtime | uguale |
| Pannello destro | `Review`, `Agents`, `Brain`, `Skills`, chiusura | uguale; aggiunge espansione a schermo intero (`KeplerRightSidebar.tsx:589-614`) |
| Brain | contesto, sessioni, modalità, delivery gate, prove, artefatti, consegna GitHub, approvazioni, router | uguale |
| Governor | decisioni, obiezioni, skill, capacità, route modello, benchmark, SBOM, tracce OTel | uguale |
| Overview | contatori, sette pannelli, azioni rapide | uguale (titoli con `&amp;`, per esempio `Control Plane &amp; Integration Health`, `OverviewView.tsx:307`) |
| Progetti e repository | progetto, membri, compiti, repository, telemetria GitHub, indice | uguale |
| Compiti | `Engineering Tasks`, nuovo compito con tutti i campi, dettaglio, prove, storico | uguale |
| Agenti ed esecuzioni | registro agenti, invio esecuzione, tabella, eventi, log | uguale |
| Verticali | registrazione, ricerca, schede `Overview`, `Rules &amp; Tools`, `Agents &amp; Plans`, limiti, verticalizer | uguale; aggiunge la scheda `Memory` (`VerticalsView.tsx:342-350`) |
| Approvazioni e incidenti | approvazioni con nota, incidenti SEV-1/4, inbox con filtro | uguale |
| Knowledge e governance | memoria a 10 categorie, documenti, team, inviti, integrazioni, route, politiche, budget, audit SHA-256 | uguale, divise in sotto-schede |
| Editor, GitHub e Docker, browser | file, ricerca, salvataggio con revisione, linguaggio, git, stage, commit, push, PR, clone, agente, task, Docker, aggiornamenti, browser con prove | uguale (`WorkspaceEditorView.tsx:669-853`); il browser usa gli stessi tipi che il main già applicava |
| Workflows | progetto, editor a grafo, bozza, pubblicazione, n8n, pianificazione, storico | uguale; aggiunge intestazione con stato della bozza |
| IDE Store, Themes, Repo Study | cinque schede dello store, 12 temi (9 scuri, 3 chiari), studio e lezioni | uguale; i due temi chiari hanno colori più scuri per il contrasto |
| Avvio e diagnostica | onboarding, diagnostica Herdr, runner SSH | uguale |

Funzioni davvero sparite e già ripristinate:

1. Le cinque lingue (`en`, `fr`, `es`, `de`, `ja`) restituivano `undefined` per ogni testo: i cataloghi erano diventati `{}`.
2. Il catalogo MCP passava da 10 a 5 voci e quello dei plugin da 10 a 4, con nomi e descrizioni inventati; `filterCatalogItems` perdeva il filtro per categoria.
3. La chiave `kepler_workspace_auto_update` diventava `kepler:workspace-auto-update`: l'impostazione già salvata dall'utente spariva.
4. `workspaceAppImageNames` passava da 4 nomi a 2, perdendo le grafie `kepler-...` e `...-x86_64.AppImage` cercate dall'aggiornatore.

## 3. Il brief è rispettato?

| Regola | Esito | Prova |
|---|---|---|
| 1. Nessuna funzione tolta | **Non rispettata, corretta** | Traduzioni, cataloghi, chiave salvata e nomi AppImage erano spariti; ripristinati nei commit qui sotto. Tutte le viste e le scorciatoie restano. |
| 2. Contratto dati in sola lettura | Rispettata | Nessuna modifica a `src/shared/commandCenter.ts`, `apiClient.ts`, `src/server/**`, `src/main/**`, `src/preload/**`, `convex/**`. Sono cambiati altri moduli `src/shared/*` (tipi e cataloghi), non elencati nella regola. |
| 3. Licenza, marchio, firma DCO | **Non rispettata** | `LICENSE`, `NOTICE` e intestazioni intatti; ma `8fe1501` e `362dfa3` non hanno `Signed-off-by`, come chiede la DCO. Non si corregge senza riscrivere commit già su main: decide il titolare. |
| 4. Nessuna dipendenza, font o icona nuova | Rispettata nella sostanza | `git diff 568c9b6 362dfa3 -- package.json` non aggiunge né toglie librerie e i lockfile non cambiano. Però il refactor ha cambiato gestore e versione di Node: ripristinati. `index.html` carica ancora Google Fonts (era così prima). |
| 5. Solo token `--cc-*` | Rispettata | Zero `#hex`, `rgb()` o `hsl()` nei `.tsx` del command center. La scala è in `commandCenter.css:10-45`; i 12 temi restano su `data-cc-theme`. |
| 6. Testo inglese, breve, senza emoji | Rispettata | Aggiunte solo stringhe in inglese; nessuna emoji. Due trattini lunghi restano in commenti, non nel testo mostrato. Alcune etichette sono state chiarite (`Filter` → `Filter conversations`) e questo va detto. |
| 7. Caricamento, vuoto, errore | Rispettata | `UiStates.tsx` fornisce `ViewSkeleton`, `EmptyStateCard`, `ErrorStateCard`, `FilterChipBar`, `ListShowMore`, `SideSheet`; usati in Overview, Brain, Governor, Approvazioni, Agenti, Documenti, Store, Workflows, thread. |
| 8. Accessibilità | Rispettata, misurata | Anello di fuoco visibile (`commandCenter.css:4752`), `prefers-reduced-motion` (`:4803`), bersagli da 44 px (`:4825`), 301 righe con `aria-*` o `role`. Contrasto calcolato sui 12 temi: testo del corpo da 9,14:1 a 16,27:1; testo secondario da 6,19:1 a 10,36:1. Tutti sopra 7:1 e 4,5:1. |
| 9. Sei larghezze | Non verificata a occhio | Le regole ci sono (`commandCenter.css:6147` elenca 1920, 1440, 1180, 1024, 1020, 820, 768, 600, 390; il pannello destro diventa foglio sotto 1020 px, la barra sinistra cassetto sotto 820 px). Non ho potuto aprire l'app con dati veri in un browser. |
| 10. Sicurezza | Rispettata | Nessun `dangerouslySetInnerHTML` nel command center. `localStorage` contiene solo tema, layout, filtro missione e l'interruttore aggiornamenti: nessun token o segreto. `.env.example` aggiunge nomi di variabili, nessun valore. |

Modifiche ai `tsconfig` non richieste dal brief: allargano i file controllati e aggiungono un
alias `@private/*` con ripiego su `src/shared/noOverlay.ts`. Passano il controllo dei tipi e non
tolgono nulla; le lascio.

## 4. Dipendenze

Nessuna libreria aggiunta, tolta o cambiata di versione. `pnpm-lock.yaml` e `bun.lock` sono
identici alla base. Le tre correzioni di sicurezza (`undici@6`, `undici@7`, `fast-uri@3`) erano
state spostate da `pnpm-workspace.yaml` a un blocco `overrides` di `package.json` che pnpm
ignora: il commit `a898463` le rimette dove pnpm le legge. Il progetto usa pnpm (CI, README,
CONTRIBUTING, `release.yml`), non npm.

## 5. Controlli

Macchina: Node v26.14.0. `pnpm` non è installato qui, quindi ho lanciato gli stessi script con
`npm run` (il testo degli script è identico). La copia di base per il confronto è
`git archive 568c9b6` in una cartella temporanea, con lo stesso `node_modules` tramite
collegamento. La colonna «Dopo le correzioni» è rimisurata sul ramo che le contiene tutte.

| Controllo | Base `568c9b6` | Dopo le correzioni |
|---|---|---|
| `typecheck` (`tsc` node + web) | passa | passa |
| test mirati (`vitest run src/renderer/src/command-center src/shared/storeCatalog.test.ts src/shared/i18n`) | — | 6 file, 37 test, 37 passati |
| `vitest run` completo | 373 file: 182 rossi, 2960 verdi, 1 saltato (3143) | 374 file: 181 rossi, 2966 verdi, 1 saltato (3148) |
| Test rossi nuovi rispetto alla base | — | **0** |
| `build` web (Vite) | passa | passa (2325 moduli; avviso: un blocco da 2,18 MB) |
| `build:electron` | **fallisce** | **fallisce identicamente** |
| `scripts/release.test.ts` | 1 rosso | 1 rosso, lo stesso |

`build:electron` si ferma su main e sul ramo con lo stesso errore, quindi non viene da AI
Studio: `src/shared/agents.ts:8` importa `withFiles`, che `src/shared/uploads.ts` non esporta.
Nella stessa suite resta rosso, anche sulla base, `keeps every production dependency imported by
the desktop and its API`: il `node_modules` di questa macchina non corrisponde al lockfile
(extra `@babel/parser` e altri), non al codice dei due commit. I 181 rossi sono quelli già rossi su main
in questa macchina (convex, main, script), non introdotti dai due commit.

## 6. Difetti corretti (un commit per difetto)

| Commit | Difetto | Correzione |
|---|---|---|
| `2f156e7` | `locales/index.ts` con cataloghi vuoti: ogni `t()` restituiva `undefined` | ripristinato il file di `568c9b6` |
| `a4bf420` | cataloghi MCP/plugin ridotti e inventati, filtro categoria tolto | ripristinato `storeCatalog.ts` (10 MCP, 10 plugin, filtro a tre argomenti) |
| `a898463` | Node 24→22, `.nvmrc` e `pnpm-workspace.yaml` cancellati, script npm | ripristinati `package.json`, `.nvmrc`, `pnpm-workspace.yaml` |
| `f40665e` | tolto il permesso CSP per i font già collegati e spento l'HMR | ripristinato `vite.web.config.ts` |
| `f23e5e9` | chiave `localStorage` rinominata, nomi AppImage ridotti | ripristinato `workspaceTools.ts` |
| `eaeeb18` | avviso agli ascoltatori anche senza cambio di visibilità | rimesso il ritorno anticipato, tenuto il `try/catch` |

## 7. Lacune

- Non ho aperto l'app in un browser con sessione e dati veri: le sei larghezze e i 12 temi sono
  controllati solo nel codice e nel contrasto calcolato. Serve una prova visiva del titolare.
- `pnpm install --frozen-lockfile` non è stato eseguito (pnpm assente): il lockfile non è stato
  toccato, ma la coerenza va provata in CI.
- `build:electron` e la creazione dei pacchetti restano rotti su main, prima di questi commit.
- Le firme DCO dei due commit di AI Studio mancano: non le aggiungo perché vorrebbe dire
  riscrivere commit già presenti su main.
- La CI di GitHub non è partita: i due lavori `check` e `windows` si fermano in 2 secondi con
  «The job was not started because your account is locked due to a billing issue». Non dipende
  dal codice; serve il titolare. Per questo i controlli qui sopra sono locali.
