# Lezioni dal lavoro UI di agy (27/11/2026)

Scopo: far imparare a tutti gli agenti (Claude e i suoi subagenti, Codex, OpenCode, i C-agent come CTO e CMO) ciò che nella console di agy funziona, con prove nel codice. il titolare giudica il lavoro di agy eccellente. Questo file non sostituisce [0016](../decisioni/0016-lingua-visiva-aaa.md), [0020](../decisioni/0020-impostazioni-e-spazio-aaa.md), [0024](../decisioni/0024-panoramica-centro-voce-fa-tutto.md), [0025](../decisioni/0025-centro-comando-voce-tema-chat-aaa.md) né la sezione «Never remove, always compare» di `AGENTS.md`. Le applica a esempi veri.

## Cosa ho letto e quanto è sicura l'attribuzione

- Diff non committato nell'albero condiviso, letto alle 19:10 del 27/11: 46 file modificati in `ui/` (circa 2200 righe aggiunte, 360 tolte) più i file nuovi di agy (`ui/src/components/notifications/`, `CopyButton.tsx`, `chat-actions.ts`, `export-utils.ts`, `push-prefs.ts`, `short-name.ts` e i loro test). Ho escluso `ui/src/app/sito`, `ui/src/components/site` e `ui/src/lib/site*`.
- Il grosso del lavoro precedente (Panoramica, voce, token, grafo del Brain, componenti del design system) è dentro il commit di consegna `663ed99` (18:06). Tutti i commit hanno un solo autore: non si separa per autore. L'attribuzione viene da `docs/COORDINAMENTO-SESSIONI.md` (note delle 11:45, 12:31, 16:30, 17:10) e dai messaggi che il processo principale di agy ha mandato ai suoi sotto-agenti (`~/.gemini/antigravity/brain/*/.system_generated/messages/`).
- Certo di agy: Panoramica (griglia HUD, colonna mobile 2x3), tema chiaro con nuovi token, campanella e pagina Notifiche, Finanze, Market consigliati, Brain. Dedotto: menu delle chat recenti in sidebar, azioni di chat, ricerca rapida. La nota delle 16:30 assegnava a un'altra sessione Claude `Card`, `EditorialRow`, `FilterPills`, `Sidebar`, `core-ui` e il Market: le righe di quei file nel diff possono essere di una sessione o dell'altra.
- Il processo principale di agy (conversazione `ae966334`) è un database binario: non l'ho aperto. Del metodo vedo solo ciò che i sotto-agenti hanno ricevuto e restituito.
- Verifiche mie, a sola lettura: `tsc --noEmit` esce 0; `eslint` sui file cambiati dà 0 errori; `bun test` su voce, Panoramica, `css-tokens`, `feature-contract`, `wake-word`, `chat-actions`, `push-prefs`, `export-utils`, `short-name`: 91 test verdi, 0 rossi. I tre test rossi segnalati alle 17:10 oggi passano. Non ho lanciato `bun test src` intero né `next build`.

## 1. Cosa fa agy e funziona

### 1.1 Layout e densità

- **Il contenitore decide, non lo schermo.** La Panoramica è un contenitore `overview` (`overview.css:4`) e la griglia HUD cambia a `@container overview (min-width: 52rem)` (`overview.css:731`): tre colonne con il nucleo al centro, una colonna sotto i 52rem. Su telefono i sei riquadri diventano una griglia 2x3 senza buchi (messaggio ad agy delle 16:27, controllo «balanced widths, zero orphan gaps»).
- **Scala densa e coerente con 0024.** Testo 14 px, titoli 23 px, controlli 32 px col mouse (`tokens.json`: `fontSize` 12,5/14/15,5/19/23 e `controlDense` 2rem). Quel che c'era prima (13/15/17/22/28) è stato abbassato in blocco, non pagina per pagina.
- **Righe, non card.** Un elenco di cose uguali è una `EditorialList` con linee sottili; nelle finestre e nei pannelli la scatola attorno all'elenco sparisce (`globals.css:923`), così non nascono card dentro card.
- **Pagine con poco da dire restano corte.** Il pannello delle notifiche mostra al massimo 12 voci (`NotificationBell.tsx:209`) e rimanda alla pagina completa; la ricerca mostra 8 chat recenti, non tutte.

### 1.2 Scelta dei componenti

- **Azioni di riga in un menu «⋯».** `ActionMenu` (popover nativo, frecce, ritorno del fuoco, `ActionMenu.tsx`) serve le chat recenti in sidebar (`Sidebar.tsx:385`), la cronologia (`HistoryPopover.tsx`) e la testata della chat. È la regola di 0020 applicata: Rinomina, Esporta, Elimina non sono tre pulsanti per riga.
- **Filtri come pillole con conteggio.** Automazioni usa `FilterPills` con «Tutte / Attive / In pausa / Con errori» e i numeri (`AutomazioniView.tsx:354`); «Con errori» compare solo se ce ne sono. Il Brain trasforma le etichette da `Badge` mute in filtri premibili con `aria-pressed` (`BrainView.tsx:361`) e un chip «Etichetta: #x» per toglierlo.
- **Comandi veloci dove l'utente già guarda.** La ricerca (`SearchDialog.tsx:53`) ha «Azioni rapide» (nuova chat, cambia tema), «Sezioni» e «Conversazioni recenti» nello stesso elenco con frecce da tastiera. Il cambio tema esiste in sidebar, nel menu e in ricerca, e tutti leggono lo stesso hook `useIsDarkTheme` (`theme.ts:48`), estratto dal codice che prima stava solo in `Sidebar`.
- **Esporta e copia vicino al dato.** `CopyButton` (con ripiego se `clipboard` manca), «Esporta .md» sulla nota, «Esporta CSV» sulle fatture. Il CSV neutralizza le formule (`export-utils.ts:3`, `=`, `+`, `-`, `@`) e ha un test.

### 1.3 Token e tema chiaro/scuro

- **Il valore si cambia in un posto solo.** Il tema chiaro ha un canvas caldo `#F6F5F0` con superfici bianche sopra (`tokens.json:8`, generato in `tokens.css:80` e `:117`); le card si staccano dal fondo senza ombre pesanti. Il flusso è quello della regola: `tokens.json`, poi `bun run build:tokens`.
- **Contrasti calcolati da me sui nuovi valori (WCAG):** testo secondario `#5E5D57` su canvas 6,05:1, su bianco 6,61:1; verde 6,16, ambra 5,19, rosso 6,12, info 6,72 su bianco; testo scuro sull'accento 7,19:1. Il giallo sul bianco passa da 1,68:1 a 2,47:1 (resta sotto 3:1 come segnale unico, vedi sezione 4).
- **Tema chiaro e scuro tenuti entrambi.** Ogni verifica di agy elenca «Light» e «Dark» e il controllo che nessun blocco resti scuro a forza (`.scheme-dark` assente dal DOM, messaggio delle 16:11). Lo scuro non è stato toccato nei valori.
- **Gli effetti legati al tema stanno sotto il tema.** Il bagliore del nome nella Panoramica vale per `prefers-color-scheme: dark` e per `data-theme="dark"`, non per un `if` in JS (`overview.css:893-900`).

### 1.4 Animazioni

- Lo stato della voce è un attributo (`data-state="listening|thinking|speaking|waiting"`) che cambia solo due variabili CSS, tono e velocità (`overview.css:784-788`). Niente animazioni separate per stato.
- Ogni file con animazioni ha il blocco `prefers-reduced-motion` (`overview.css:403`, `:643`, `:833`; `wake-widget.css:137`, `:335`, `:384`; `notifications.css:279`). La parte di logica dell'animazione della sfera è una funzione pura con test (`orb-motion.ts`, `orb-motion.test.ts`).

### 1.5 Mobile prima

- Sotto `48rem` o con `pointer: coarse` i controlli salgono a `--w-touch-target`: pulsanti della Panoramica (`overview.css:343`), widget voce (`wake-widget.css:350`), menu delle chat recenti che da 30 px diventano 44 px e sempre visibili (`shell.css:1780-1800`). Col mouse il menu appare solo al passaggio.
- La campanella e il microfono stanno nella barra mobile e hanno posti dichiarati (`wake-widget.css`, `right: calc(... + 92px ...)`) perché agy ha misurato la sovrapposizione a 390 px.
- Il pannello notifiche è un `popover="auto"` nativo (`NotificationBell.tsx:109`): chiude con Esc e con un tocco fuori, senza gestire l'evento a mano.
- I riquadri della Panoramica, i pulsanti d'azione e le pillole della sidebar a barra (960 px) sono stati misurati uno per uno: il testo «Claude» non deve uscire dal riquadro e i tre controlli in basso (avatar, campanella, tema) non coprono il microfono.

### 1.6 Vuoto, caricamento, errore

- Il caricamento ha la stessa forma del risultato: `Gate` ora accetta `shape="cards"` (`core-ui.tsx:214`) e il Market lo usa, quindi la pagina non salta quando arrivano i dati.
- Il vuoto dice cosa fare nel punto in cui apparirà il contenuto (`NotificationBell.tsx:200-208`: «Nessun avviso qui» e una frase diversa se i push sono accesi o no).
- Gli errori hanno `role="alert"` e vengono scritti sul posto: errore di esportazione nella cronologia, errore di archiviazione sotto «Recenti» (`Sidebar.tsx`). I risultati positivi usano `role="status"`.
- Le azioni distruttive passano da `ConfirmActionDialog` e dicono cosa succede davvero: «I messaggi vengono archiviati e la conversazione scompare da Recenti e Cronologia».

### 1.7 Riuso e sostituzione

- Estrae in funzioni pure quel che prima era un `if` in JSX. In `McpSkillsMarketView.tsx:323` `runServerAction` smista su `serverAction()` di `market-labels.ts` (collega con Google, attiva, apri Collegamenti, controlla). Il pulsante che «sparisce» nel diff è in realtà spostato in una funzione con test (`market-labels.test.ts`).
- Estrae gli helper condivisi: `downloadTextFile` e `safeSlug` stanno in `chat-actions.ts` e li usano Brain, Finanze, Calendario, Posta, Clienti e altre viste; `useIsDarkTheme` sostituisce due copie.
- Non cancella le funzioni vecchie quando le allarga: il Market tiene il pulsante «Controlla» come caso `probe`; la cronologia chat tiene «Archivia» ma lo rinomina «Elimina chat» con conferma.
- Dove un comportamento cambia per tutti lo dice nel nome o nel commento (`useIsDarkTheme` risolve «chiaro» anche quando la scelta è «di sistema»; `Skeleton` ha una terza forma, non una copia).

### 1.8 Panoramica e voce

- Panoramica come centro di comando puro, come in 0025: niente barra di testo (`OverviewTalk`), niente interruttore di viste duplicate. Restano le azioni «Parla con er0s» e «Apri Chat» in testata, sei riquadri (Da approvare, Agenda, Agenti, Automazioni, Browser, Motore) e il nucleo vocale (`OverviewView.tsx`, `OverviewWidgets.tsx:262`).
- Ogni riquadro è un tocco verso la pagina piena e mostra cifra e una riga di stato (`Widget`, `OverviewWidgets.tsx:28`). Il primo riquadro, Da approvare, decide in loco con Approva/Rifiuta e ora mostra la scadenza (`approvalExpiryText`, riga 111).
- Dopo un comando la risposta compare sotto con copia, «Continua in Chat» e «Chiudi»; si richiude da sola solo quando l'utente la nasconde (`OverviewView.tsx:113-115`, chiave `domanda::id risposta`), non a tempo.
- La voce ha una macchina a stati scritta in funzioni pure (`wake-view.ts`, `wake-machine.ts`, `orb-motion.ts`) con 91 test verdi nel complesso; il widget di scrittura nella barra mobile ha misure proprie per 390 px.

## 2. Il metodo che l'ha reso buono

Dichiaro cosa è provato dalle tracce e cosa è dedotto.

Provato dai messaggi e dai log dei sotto-agenti di agy (`brain/d37c3e23…`, `9ce03e04…`, `e0a9008f…`, `e00c63d7…`):

- **Chi scrive non è chi collauda.** Il processo principale modifica il codice, riavvia il server di sviluppo e manda a un sotto-agente un elenco numerato di controlli. Il sotto-agente apre la console autenticata e risponde con numeri.
- **Le misure sono esatte e ripetibili.** Richieste tipiche: `getBoundingClientRect()` di ogni riquadro, `scrollWidth <= innerWidth`, 0 errori in console, 0 risposte HTTP maggiori o uguali a 400, nome del file di ogni schermata. «Do NOT invent or assume anything» è scritto nel messaggio delle 16:11.
- **Stesse prove in più larghezze e due temi:** 1440x900, 1024x768, 960x800 (sidebar ridotta a barra) e 390x844, ciascuno in chiaro e in scuro. I casi stretti nascono da una misura (il testo «Claude» tagliato a destra a 1024 px, messaggio delle 17:29).
- **Si ripete dopo ogni correzione.** I messaggi si susseguono dalle 15:26 alle 17:32 con liste sempre più corte: «verify the final 3 fixes», «reset error listeners between checks».
- **Verifica di codice a parte dalla verifica nel browser.** Due sotto-agenti hanno fatto un «audit a sola lettura con prove», con `file:riga`, la correzione proposta e la regola violata (touch, safe area, gergo, errori nascosti dietro le finestre). L'audit delle 18:04 è stato scritto contro il lavoro stesso di agy.
- **Il perimetro dei sotto-agenti è dichiarato.** Messaggio delle 17:32: «except ... which were already audited, and DO NOT touch `site/`». L'agente di audit non modifica nulla.

Dedotto, senza prove dirette:

- L'ordine «prima tutta la Panoramica, poi le altre pagine» e la chiusura con uno sweep di ogni tab (messaggi 17:32 e 18:02): sembra un ordine per valore, ma non l'ho visto scritto.
- Piccole cuciture: nuovi file piccoli (`CopyButton`, `chat-actions`, `export-utils`, `push-prefs`) con un test accanto, poi uso in molte viste. Lo si vede nel diff, non nelle note.
- La ricerca di migliori pratiche non è di agy: sta in `docs/design/RICERCA-UI-2026-11.md`, scritta dall'orchestratore. Non ho trovato note di ricerca di agy.
- Nessun confronto prima/dopo salvato nel repo: le schermate di agy stanno fuori, in `~/.gemini/antigravity/brain/<id>/browser_sandbox/` (un solo ciclo ne ha 462). La regola del repo chiede che stiano dentro `docs/`.

## 3. Regole per gli altri agenti (15, ognuna verificabile su un diff)

1. **Azioni ripetute per riga in `ActionMenu`.** Una riga di elenco ha al massimo un pulsante visibile oltre all'apertura; le altre azioni vanno nel menu «⋯». Controllo: nel diff, un `trailing` con più di due `<Button>` fallisce.
2. **Ogni dato passa da `Gate` o da uno stato vuoto con azione.** Caricamento con scheletro della stessa forma (`shape="list|kpis|cards"`), errore con riprova, vuoto con una frase e il pulsante che lo riempie. Controllo: una vista nuova che usa `useResource` senza `Gate` o `EmptyState` fallisce.
3. **Colori e ombre solo da token.** Nessun `#rrggbb`, `rgb(`, `rgba(` nei `.tsx` e `.css` nuovi, salvo `tokens.json`; per un'ombra serve un token. Controllo: `git diff | grep -E '^\+.*(#[0-9a-fA-F]{3,8}\b|rgba?\()'` deve restare vuoto.
4. **Valori di palette, scala o raggi solo con decisione scritta.** Un diff di `tokens.json` che cambia un valore esistente richiede un file in `docs/decisioni/` e la foto prima/dopo a 390 e 1440 px approvata da il titolare. Controllo: il commit nomina la decisione.
5. **Nessun tema forzato per schermata.** Niente nuove classi come `.scheme-dark` né `data-theme` imposto da una pagina; ogni superficie nuova si guarda in chiaro e in scuro. Controllo: foto in coppia nello stesso file, stesso percorso.
6. **Layout a colonne dal contenitore.** Le colonne cambiano con `@container` o `@min-[…rem]` sul contenitore; i breakpoint sul viewport restano alla shell. Controllo: nel diff, una nuova regola di colonne in una vista usa query di contenitore.
7. **Bersagli di tocco a 44 px.** Ogni controllo nuovo sale a `var(--w-touch-target)` sotto `(pointer: coarse), (width < 48rem)`. Controllo: nessun `min-h-[…px]` o `min-height` sotto 44 senza il blocco corrispondente.
8. **Ogni animazione ha la sua uscita.** Un `animation` o `transition` nuovo sta dentro `prefers-reduced-motion: no-preference` o ha un blocco `reduce`. Controllo: grep nel diff di `animation|transition|@keyframes` accanto a `reduced-motion`.
9. **Estrai, non copiare.** Un blocco JSX o di logica di 8 o più righe uguale in due file diventa componente o hook, e lo stesso elenco di voci di menu non si ripete in tre posti. Controllo: due frammenti identici nel diff fanno fallire la revisione.
10. **La scelta di cosa mostrare è una funzione pura con test.** Quale pulsante, quale tono, quale testo in base ai dati: funzione esportata in `*-labels.ts`, `*-text.ts` o `*-view.ts`, provata con `bun test` nello stesso commit. Controllo: ogni nuova funzione esportata di questo tipo ha un test nel diff.
11. **Errori dentro la finestra che li causa; distruttivo con conferma.** Un `DialogModal` con invio mostra l'errore in un `role="alert"` interno; «elimina», «archivia», «scollega» passano da `ConfirmActionDialog` con il testo di cosa succede davvero. Controllo: le due condizioni nel diff di ogni finestra nuova.
12. **Il browser conserva solo preferenze di quel dispositivo.** `localStorage` sempre in `try/catch`, mai per dati che un altro dispositivo o un agente deve leggere, e la scritta della UI dice «su questo dispositivo». Controllo: ogni accesso nel diff ha il `try` e il dato non compare in una pagina condivisa.
13. **Testo per il cliente senza gergo.** Nessun «VAPID», «Service Worker», «payload», nomi di variabili o codici tecnici nelle stringhe visibili; il dettaglio tecnico va in una sezione Avanzate. Controllo: grep delle stringhe italiane nuove contro un elenco di parole tecniche.
14. **Prima/dopo, misure e collaudatore separato.** Ogni consegna grafica allega, dentro `docs/design/`, foto a 390 e 1440 px in chiaro e scuro, e un verbale di un collaudatore che non ha scritto il codice: `scrollWidth <= innerWidth`, 0 errori in console, 0 risposte maggiori o uguali a 400, `getBoundingClientRect()` dei pezzi principali. Controllo: i file esistono e citano il commit.
15. **Un componente condiviso non cambia in silenzio.** Cambiare il comportamento predefinito o l'aspetto di un componente del design system (`FilterPills`, `EditorialList`, `Card`) richiede nel messaggio di commit l'elenco delle viste toccate e la foto di ciascuna. Controllo: un diff in `design-system/components/` senza elenco delle viste fallisce.

## 4. Da controllare prima del rilascio (rischi e cose non finite)

Prima i difetti di forma che la mia verifica ha trovato, poi quelli che l'audit di agy stesso ha già elencato alle 18:04 e che alle 19:10 sono ancora nell'albero.

### 4.1 Rispetto delle decisioni e di «Never remove, always compare»

- **Palette cambiata.** `tokens.json` ha spostato il tema chiaro: canvas da `#FFFFFF` a `#F6F5F0`, superficie da `#F7F6F2` a `#FFFFFF`, accento da `#F2C230` a `#D49B00`, bordi e grigi più scuri, scala 13/15/17/22/28 a 12,5/14/15,5/19/23. La tabella di 0016 dice ancora i valori vecchi e la nota delle 16:30 dice «palette e tema invariati». Serve la decisione scritta e l'approvazione del titolare con foto prima/dopo (la scala densa è coerente con 0024 punto 6, i colori no).
- **Scatola attorno agli elenchi.** `globals.css:912` dà a ogni `EditorialList` bordo, raggio, fondo e ombra. 0016 regola 2 e 0020 punto 4 dicono righe senza bordo e card solo per oggetti che si aprono; il commento originale del componente diceva «no box around the list». C'è la protezione per i contenitori annidati (`globals.css:923`), ma resta una scelta che cambia ogni vista con un elenco.
- **`FilterPills` ora va a capo di default** (`FilterPills.tsx:19`, `wrap = true`): cambia ogni pagina che lo usa senza una foto per pagina.
- **Brain vivo nella Panoramica.** `BrainScene.tsx` e `OverviewTalk.tsx` non sono più importati da nessuno; 0025 ha deciso di toglierli dalla Panoramica, 0024 diceva «accanto al Brain vivo». Prima del rilascio una foto affiancata e la lista «c'era / c'è ancora».
- **Pulsanti ripetuti.** `AutomazioniView.tsx` ha cinque pulsanti per riga (Esegui ora, Storico, Duplica, Pausa, Elimina) e agy ne ha aggiunto uno (`Duplica`, riga 432). L'audit di agy dice di portarne tre nel menu «⋯»; 0020 dice «mai una fila di pulsanti ripetuti».
- **Ricerca sempre visibile.** `TasksView.tsx:37` ha `SEARCH_THRESHOLD = 1` con sopra il commento «Below this many tasks a search field is noise»: commento falso e campo di ricerca già da 2 attività.

### 4.2 Contrasto e accessibilità

- L'accento `#D49B00` fa 2,47:1 sul bianco e 2,27:1 sul canvas. Va bene come riempimento con testo scuro sopra (7,19:1), non come unico segnale. 11 componenti usano ancora `outline-[var(--color-accent)]` come anello di fuoco: sotto i 3:1 richiesti. Il fuoco globale usa invece `--info` (`globals.css:28`, 6,72:1): allineare.
- Bordi di card e di campi: `--color-border` `#E0DDD3` su canvas fa 1,24:1 e il bordo forte `#C5C1B5` su bianco 1,80:1. Sono bordi decorativi, ma un campo di modulo ha bisogno di 3:1 o di un fondo distinto (vedi `RICERCA-UI-2026-11.md`, criterio WCAG 1.4.11).
- Bersagli sotto i 44 px, già nell'audit di agy: `.notif-pill` 28 px (`notifications.css:110`, senza regola per touch), interruttore preferenze 28 px sui tablet (`notifications.css:302`, la regola vale solo sotto 768 px), tag del Brain 30 px e chip di chiusura 28 px (`BrainView.tsx`), menu delle chat recenti 30 px con `!important` (`shell.css:1785`). L'ultimo contraddice 0024 (32 px col mouse).
- Area sicura iOS: `shell.css:969-974` toglie `env(safe-area-inset-bottom)` dalla barra di scrittura su telefono con il commento «gestita dalla barra in basso», ma non esiste una barra in basso. Verificare su un iPhone vero.
- Errori nascosti dietro una finestra aperta: l'audit delle 18:04 elenca nove viste (Posta, WhatsApp, Browser, Clienti, Vendita, Fatturazione e contratti, Market, Persone, Lead) dove il `Notice` sta sulla pagina mentre l'utente è nel `DialogModal`. È ancora così.
- In `ApprovalsView` il dettaglio si chiude prima della risposta del server: se l'invio fallisce l'errore non si vede (audit 18:04).

### 4.3 Codice morto, duplicati, prove che mancano

- Nessun componente tolto è ancora importato (`tsc` esce 0). Rimangono però file senza chiamanti: `overview/BrainScene.tsx` (393 righe), `overview/OverviewTalk.tsx`, `overview/scene-layout.ts` con il suo test, e in `overview.css` le classi `.ov-views`, `.ov-view`, `.ov-talk`, `.ov-map`, `.ov-history`, `.ov-stage`, `.scene*` senza JSX. Anche `.scheme-dark` in `tokens.css:151` e `build-tokens.ts:50` non lo usa più nessuno dopo 0025.
- Codice duplicato: la finestra «Rinomina chat» sta uguale in `Sidebar.tsx:410` e `ChatView.tsx:628`; l'elenco di voci del menu «Rinomina, Esporta Markdown, Esporta JSON, Elimina» sta in tre file; `NotificationsView.tsx:405-460` ripete quattro volte lo stesso blocco di diagnosi; il file ha 702 righe.
- Gergo al cliente: `NotificationsView.tsx:435` e `:450` mostrano «Service Worker» e «Server VAPID». Contro 0019 e 0024.
- Titoli delle chat rinominate in `localStorage` (`chat-actions.ts:20`): non seguono l'utente su un altro dispositivo né sono visibili agli agenti. L'interfaccia non lo dice.
- Colori grezzi nel diff: `globals.css:918` (ombra di `.ds-editorial-list`), `overview.css:880`, `notifications.css:27`, `:52`, `:260`, `:339`, `:340`, `overview.css:663`, `:693`, `:929`, e ombre `rgba(24,24,22,…)` scritte dentro classi Tailwind di `AppearanceView.tsx:25`, `AgentsView.tsx:211`, `MarketTile.tsx:25` e `BrainView.tsx:124`. L'unica eccezione ragionevole è `manifest.ts:28` (`#050505`, il manifest vuole un valore letterale).
- Prove che mancano: nessun test per `use-notifications.ts` (250 righe, polling e eventi di visibilità), per `NotificationBell.tsx`, per `push.ts` (406 righe, 251 aggiunte) e per `approvalExpiryText`; `sw.js` ha 118 righe nuove (azioni, badge, rinnovo dell'iscrizione) che un test unitario non prova: serve un telefono vero (iOS e Android) e `human-browser-stress-test`.
- La verifica di agy è su un server di sviluppo (`next dev` dietro Tailscale), non su una build di rilascio. Prima di consegnare: `next build`, `scripts/check-nomi.sh`, `bun test src` intero e il collaudo con sessione vera.
- Le schermate di agy non sono nel repo. Senza foto prima/dopo salvate in `docs/design/`, il «Mai togliere, sempre confrontare» di `AGENTS.md` non si può dimostrare.

### 4.4 Proprietà dei file

- Le note di `COORDINAMENTO-SESSIONI.md` assegnano gli stessi file a sessioni diverse (16:30 sessione Claude per componenti e Sidebar; 17:10 tutta la grafica ad agy). Prima del commit di questi file, `git diff` file per file e commit con `scripts/commit.sh` solo delle righe di chi li ha fatti; il commit `663ed99` ha già annullato per errore `621d26e` e `c871fdd` (ripristinati con `cf0d465`).
- `use-resource.ts` è stato cambiato da Claude alle 17:00 (cache in memoria): i nuovi hook delle notifiche devono continuare a passare di lì.
