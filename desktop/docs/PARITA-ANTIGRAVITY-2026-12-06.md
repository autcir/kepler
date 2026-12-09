# Kepler e Antigravity 2: confronto di funzioni e di grafica (6/12/2026)

Questo documento confronta Kepler con l'app desktop Antigravity 2.38 di Google, schermata per schermata. Serve a portare Kepler allo stesso livello di grafica e di funzioni, e poi a mettere in mostra quello che Kepler fa in più. I lavori sono divisi in ondate. Ogni ondata ha un ticket in `.scratch/parita/` scritto per un agente di codice che non conosce questo lavoro.

Kepler è open source. Qui non ci sono nomi di persone, indirizzi, titoli di conversazioni o nomi di clienti. Le schermate di Antigravity restano fuori dal repo: qui ci sono solo descrizioni e gettoni misurati.

## Come è stato misurato

- **Antigravity:** app desktop 2.38.0 su Linux, piano di prova, disposizione «Software Engineering». Ogni schermata è stata aperta e chiusa senza mandare messaggi, senza avviare agenti e senza cambiare impostazioni. I gettoni vengono da `getComputedStyle` e dalle variabili CSS della pagina, con la finestra a 1440x900.
- **Kepler:** `main` alla revisione `e5db811`, server web locale avviato con `tsx server.ts` su un archivio nuovo, primo accesso creato dalla schermata di avvio, finestra a 1440x900 in un browser senza finestre. Le righe di codice citate sono di quella revisione.
- **Fonti pubbliche:** in fondo al documento. Le funzioni annunciate e non viste nell'app sono segnate così.

## Il quadro in breve

Kepler ha già quasi tutti i pezzi: piani a passi, verticali, revisione dei diff con accetta e rifiuta, browser, terminale, editor, workflow pianificati, catalogo di skill e MCP, banco dei modelli. Antigravity però li tiene in **una sola superficie calma**: barra laterale con le conversazioni per progetto, conversazione al centro, pannello laterale a schede che si apre solo quando serve. Kepler oggi mostra tutto insieme: tre file di schede nel pannello di destra, un riquadro di avviso che non si chiude, menu con titoli in maiuscolo, etichette della barra laterale allineate a destra, e un menu dei modelli che propone solo modelli Google invece di quelli scelti dal banco.

## Tabella delle funzioni

Stato: **uguale**, **parziale**, **manca**. Costo per un agente di codice: **P** fino a mezza giornata, **M** uno o due giorni, **G** tre giorni o più. I percorsi sono relativi a `src/`.

### Conversazione e agenti

| Funzione | Cosa fa Antigravity | Cosa fa Kepler oggi | Stato | Costo |
|---|---|---|---|---|
| Pagina di nuova conversazione | Saluto al centro, compositore sotto con tre scelte sopra il campo: dove gira (questo computer o host SSH), progetto, ramo o worktree | Titolo «Start new conversation in workspace», compositore alto 207 px con due file di pulsanti e scorciatoie sotto (`renderer/src/command-center/components/ActiveWorkspaceCanvas.tsx:128`) | parziale | M |
| Scelta del ramo e del worktree | Menu con ricerca dei rami, ogni ramo dice dove è già estratto, voce finale «Lavora in un worktree nuovo, la tua copia resta intatta» | Worktree creato dal pannello di destra (`renderer/src/command-center/components/KeplerRightSidebar.tsx:224`) e per ogni missione da Herdr; nessuna scelta nel compositore | parziale | M |
| Conversazione | Testo dell'agente senza riquadro, messaggio della persona in una bolla a destra, sotto ogni turno copia, modifica, voto, tempo | Vista turni (`renderer/src/command-center/components/AntigravityThreadView.tsx:877`), azioni del turno (`:639`) | parziale | M |
| Passi piegati | Ogni turno si piega in «Ha lavorato per 14 min» con il numero dei passi fatti; aperto mostra gruppi come «ha esplorato file, lanciato comandi, modificato un file» e i lavori in background | Pensiero e strumenti in una fisarmonica (`AntigravityThreadView.tsx:305`); la riga «Worked for» esiste solo nella vecchia app (`renderer/src/AgentPanel.tsx:452`, `shared/agents.ts:381`) | parziale | M |
| Riquadro dei file cambiati | In fondo al turno: «2 file cambiati +2 -1» e il pulsante Revisione | Hunk con Accetta e Rifiuta dentro il turno (`AntigravityThreadView.tsx:400`, `:551`) | parziale | P |
| Errori del fornitore | Riga grigia con il messaggio, l'ora di ripristino e un identificativo, per l'agente e per ogni sottoagente | Avvisi sparsi, nessuna riga uniforme per turno | manca | P |
| Sottoagenti in parallelo | Elenco «Sottoagenti 21» nel pannello di panoramica; ognuno si apre in una scheda con il suo compositore e il suo ruolo; «Vista piena» | Griglia multi agente con «Spawn 3-Agent Squad» (`renderer/src/command-center/views/MissionControlView.tsx:3116`), passi del piano su pannelli Herdr (`server/brain/planDispatch.ts:96`) | parziale | G |
| Lavori in background | Elenco «Lavori in background 44»; ognuno apre l'uscita del comando in una scheda, con copia | Uscita dei pannelli Herdr nella flotta; nessun elenco per conversazione | parziale | M |
| Domanda a lato | Una domanda veloce che non interrompe la conversazione (`/btw` e scheda «Domanda a lato») | Nessuna | manca | M |
| Dividere la conversazione | Divisione orizzontale e verticale con scorciatoia | Nessuna nella console web | manca | M |
| Coda dei messaggi | Il messaggio scritto mentre l'agente lavora va in coda oppure parte subito, a scelta | Nessuna scelta | manca | P |
| Voce | Dettatura e modalità voce con volume e microfono | Nessuna nella console web | manca | G |

### Compositore e menu

| Funzione | Cosa fa Antigravity | Cosa fa Kepler oggi | Stato | Costo |
|---|---|---|---|---|
| Menu del modello | Elenco corto, modello attivo con segno di spunta, modelli non compresi nel piano in grigio con il motivo, voce «Vedi uso» | Due modelli Google fissi nel codice (`shared/storeCatalog.ts:96`), letti dal compositore (`renderer/src/command-center/views/AntigravityComposer.tsx:216`); il banco non entra nel menu | parziale | M |
| Menu dei permessi | Quattro livelli: chiedi sempre, chiedi prima delle cose delicate, decide da solo, esegui tutto; il livello viene dalle impostazioni e si cambia per conversazione | Filtro dei comandi sempre acceso (`../scripts/commandGuard.mjs`), regole ammesse per verticale (`server/brain/launchPolicy.ts:64`); nessun menu | parziale | M |
| Menu «+» | Aggiungi contesto: file, cartella, menzioni, azioni, browser, Drive | Menu «Quick DevOps Actions» con la squadra di tre agenti (`AntigravityComposer.tsx:466`) e il pulsante Attach separato | parziale | P |
| Menu «@» | Regole, ricerca nelle conversazioni, plugin, file | Verticali V01-V12, repo e pannelli Herdr | parziale | P |
| Menu «/» | Comandi brevi: domanda a lato, obiettivo, compatta, pianifica, browser, piano, intervista, squadra, impara, più le skill e i prompt MCP | Cinque workflow DevOps (`/plan`, `/squad`, `/security-audit`, `/ci-triage`, `/release-check`) | parziale | M |
| Modo di esecuzione | Il piano è un comando (`/plan`) e un artefatto | Menu «Make a plan / Run directly» (`AntigravityComposer.tsx:603`, `:622`) | uguale | - |
| Tasto di invio | Invio manda; Ctrl+Invio a scelta nelle impostazioni | Scritta fissa «Cmd+Enter to send» anche su Linux (`AntigravityComposer.tsx:1118`) | parziale | P |

### Pannello laterale, revisione, strumenti

| Funzione | Cosa fa Antigravity | Cosa fa Kepler oggi | Stato | Costo |
|---|---|---|---|---|
| Panoramica | Riquadro a destra con Revisione, File, Terminale, Plugin, Sottoagenti, Lavori in background | Pannello con quattro schede, poi cinque sottoschede, poi le schede degli artefatti (`KeplerRightSidebar.tsx:547`) | parziale | M |
| Schede laterali | Ogni cosa aperta diventa una scheda con chiusura; «+» apre una pagina con barra di ricerca o indirizzo, Revisione, Apri file, Terminale, Browser, Domanda a lato, Plugin, sottoagenti e lavori recenti | Viste separate nella barra in alto (editor, terminale, browser) | parziale | M |
| Revisione | Per turno, diff in linea con numeri di riga, righe nascoste raccolte in «+6 righe», cerca nel diff, pulsante «Push» con menu | Hunk con accetta e rifiuta, commenti sul piano (`server/autonomous/herdrRouter.ts:1192`), PR dal pannello Brain | parziale | M |
| Artefatti | Piano, attività, schermate e note come documenti con commenti in linea | `implementation_plan.md`, `task.md`, `evidence.log` nell'ispettore (`renderer/src/command-center/views/AgentManagerInspector.tsx:216`, `:498`); intestazione che va a capo male | parziale | M |
| Terminale | Scheda «bash» nella cartella del progetto | Terminale vivo (`renderer/src/command-center/views/WorkspaceTerminal.tsx`) | uguale | - |
| Browser | Browser integrato, sottoagente browser con regole per indirizzo | Browser con accesso dell'agente da concedere e togliere (`renderer/src/command-center/views/WorkspaceBrowser.tsx:196`) | uguale | - |
| Editor | Non c'è un editor completo: c'è «Apri file» e il rimando all'IDE | Editor con esplora file, salvataggio e diff Git (`renderer/src/command-center/views/WorkspaceEditorView.tsx`) | Kepler meglio | - |

### Navigazione, automazioni, impostazioni

| Funzione | Cosa fa Antigravity | Cosa fa Kepler oggi | Stato | Costo |
|---|---|---|---|---|
| Barra laterale | Nuova conversazione, Automazioni, Plugin, poi Fissate e Progetti con le conversazioni dentro; ogni riga ha archivia e altre azioni; Impostazioni in fondo | Avvia, Inbox, Progetti, Agenti, Workflow, Conoscenza, Workspace, Playground, Specialisti; le impostazioni si aprono come elenco dentro la barra (`renderer/src/command-center/components/KeplerLeftSidebar.tsx:943`) | parziale | M |
| Conversazioni fissate e per progetto | Fissate in alto con Ctrl+1-9, poi raggruppate per progetto con l'età | Fissate supportate (`KeplerLeftSidebar.tsx:133`), raggruppamento per workspace | parziale | P |
| Cerca conversazioni | Ctrl+K: conversazioni recenti con progetto ed età | Palette dei comandi con Ctrl+K (`renderer/src/command-center/CommandCenterApp.tsx:293`) | parziale | P |
| Palette dei comandi | Ctrl+Shift+P con circa 25 comandi e le loro scorciatoie | Palette con azioni DevOps (`renderer/src/command-center/components/CommandPalette.tsx:110`) | parziale | P |
| Automazioni | Pagina con Pianificate, Sempre attive, In pausa; prossima e ultima esecuzione; «Nuova» apre un modulo (titolo, modello, stessa conversazione o nuova ogni volta, ogni giorno alle 9:00 con fuso, istruzioni); «Crea con un prompt» apre una conversazione guidata | Workflow con pianificazione a intervalli (`renderer/src/command-center/views/WorkflowsView.tsx:341`, `server/workflows/proposal.ts:18`), banco del mattino (`server/brain/morningBench.ts:43`) | parziale | M |
| Personalizzazioni | Marketplace e Installati, ricerca, scheda in evidenza, sezioni con «+» per aggiungere | Store di skill, MCP e estensioni (`renderer/src/command-center/components/SkillsMarketplaceView.tsx`, `views/McpCatalog.tsx`, `views/OpenVsxCatalog.tsx`) | parziale | M |
| Impostazioni | Finestra 886x720 con indice a sinistra: Generale, Applicazione, Aspetto, Scorciatoie, Notifiche, Modelli e uso, Browser, più una pagina per ogni progetto; ricerca nelle impostazioni | Viste sparse (Governor, Integrations, Themes) aperte dalla barra laterale | manca | G |
| Disposizione dell'interfaccia | «Software Engineering» completa o «Knowledge Work» semplice: nasconde worktree e diff, mostra il progresso in una riga | Una sola disposizione | manca | M |
| Scorciatoie | Pagina con circa 60 scorciatoie divise per navigazione, conversazione, disposizione | Poche scorciatoie, nessuna pagina | manca | P |
| Modelli e uso | Piano, credito, limite settimanale e delle 5 ore in percentuale | Banco modelli (`renderer/src/command-center/views/BenchView.tsx:8`), nessun uso | parziale | P |
| Notifiche e suono | Notifica di sistema e suono quando serve una decisione o l'agente finisce | Notifiche nell'app desktop (`main/notify.ts:49`), nessuna scelta | parziale | P |
| Tema | Contrasto normale o forte, carattere, dimensione, colori modificabili, anteprima del codice | Studio dei temi con 11 temi (`renderer/src/command-center/views/ThemeStudioView.tsx`) | uguale | - |
| Esecuzione su host SSH | «Questo computer» o «Host SSH» per ogni conversazione | Runner Herdr remoto registrato con host SSH (`renderer/src/command-center/components/HerdrSetupBanner.tsx:357`) | parziale | M |
| Controllo a distanza | Lavorare con gli agenti locali da un altro dispositivo | Abbinamento dell'app (`main/pairing.ts`) | parziale | M |

## Tabella della grafica

Valori misurati. Il tema di Kepler misurato è quello predefinito (blu notte e oro).

### Gettoni di base

| Gettone | Antigravity | Kepler oggi | Proposta per Kepler |
|---|---|---|---|
| Fondo dell'app | `#24273A` | `#0a0f19` | resta `#0a0f19` (marchio) |
| Barra laterale | fondo + 4% di bianco, senza bordo | trasparente sul fondo, con bordo | fondo + 4% di bianco, senza bordo |
| Superficie di card e menu | fondo + 4,8% di bianco; bordo bianco 6-8,5% | `#111927` e `#182335`; bordo `#26354a` e `#3e526d` | `#111927` per card e menu, bordo bianco 7% |
| Testo principale | `#FFFFFF` (14,7:1) | `#e6edf7` (16,3:1) | resta |
| Testo secondario | `#BCBDC6` (7,9:1) | `#aebcd0` (10:1) | resta |
| Testo spento | `#87888F` (4,2:1, sotto AA) | `#899bb4` (6,8:1) | resta: non si copia un grigio sotto AA |
| Segnaposto | `#636470` (2,5:1) | come il testo spento | resta |
| Accento | blu `#2F71E3`, solo su pochi pulsanti pieni (Push, Crea, invio) | oro `#f0b85a` su pulsante grande, invio e voce attiva | oro solo su pulsanti pieni e focus; voce attiva in bianco 9% |
| Successo, avviso, errore | `#7aae66`, `#f3c949`, `#de5555` | `#76c7a1`, `#f1bf80`, `#f3a5ab` | restano |
| Diff | riga tolta rosso 12%, riga aggiunta verde 16% | colori dei badge | rosso 12% e verde 16% sul fondo |
| Carattere | sans variabile, pesi 350, 450 e 550; mono per il codice | Plus Jakarta Sans 450-600, JetBrains Mono, Inter in due punti | Plus Jakarta Sans e JetBrains Mono, niente Inter; pesi 400, 500 e 600 |
| Scala del testo | 10, 11, 12, 14, 16, 18, 20 px | 11, 11,5, 12, 12,5, 13, 14 px | 12/16, 14/20, 16/24, 18/28, 20/28; niente mezzi pixel |
| Raggi | 4 codice, 8 righe e pulsanti, 12 card e menu, 16, 20 compositore, 24 finestre, pillola | 4, 5, 6, 7, 8, 10, 16 e pillola | 4, 8, 12, 20, 24 e pillola |
| Spaziature | 2, 4, 6, 8, 12, 16, 24, 32, 40 (la più usata 6) | 1, 2, 3, 4, 5, 6, 8, 12 | 2, 4, 6, 8, 12, 16, 24, 32 |
| Ombra del compositore | luce interna in alto 1 px bianco 11%, anello 1 px bianco 10,6%, `0 6 16 -3` nero 32,5%, `0 2 4` nero 25% | `0 10 34` nero 32% e bordo bianco 26% | come Antigravity, colori del tema |
| Ombra dei menu | luce interna 1 px, `0 20 44 -12` nero 37,6%, `0 3 10 -2` nero 27,5% | `0 14 36` nero 34% | come Antigravity |
| Ombra delle finestre | `0 25 50 -12` nero 25% | nessuna finestra di impostazioni | come Antigravity |
| Durate | 150 ms `cubic-bezier(0.4,0,0.2,1)` quasi ovunque; pannelli 200 ms; entrate 500 ms `cubic-bezier(0.16,1,0.3,1)` | 110, 120, 130, 140 ms `ease` mescolati | 150 ms standard, 200 ms pannelli, 500 ms entrate; tutto spento con `prefers-reduced-motion` |
| Altezza dei controlli | icone 24, chip 28, righe e pulsanti 32 | righe della barra 44, chip 26-30 | righe e pulsanti 44 (regola AAA di Kepler), chip 32 con area di tocco 44 |

### Schermata per schermata

| Schermata | Antigravity | Kepler oggi | Cosa cambiare |
|---|---|---|---|
| Barra del titolo | 30 px con menu dell'app; sotto, 40 px con logo, nascondi barra, indietro, avanti, cerca | 47 px con logo, cerca, nascondi | barra unica 40 px con indietro e avanti |
| Barra laterale | larga 256 px; righe 240x32, raggio 8, margine 6 e 10; voce attiva bianco 9%; etichette di sezione 12 px | larga 255 px; righe 223x44; **etichette allineate a destra** e icone a sinistra | etichette a sinistra accanto all'icona; sezioni Fissate e Progetti come in Antigravity |
| Nuova conversazione | logo grande spento, una frase di 20 px, compositore 770 px con tre scelte sopra | titolo 28 px con link tratteggiato, compositore 720x207, quattro pulsanti di scorciatoia, riquadro di avviso fisso in basso a destra | frase corta, scelte ambiente, progetto e ramo sopra il campo, scorciatoie dentro «/», avviso che si chiude da solo |
| Compositore | 80 px, raggio 20, una riga: campo, poi «+», modello, permessi, microfono, invio tondo 32 px | 207 px, raggio 16, due file di pulsanti, «Attach» e «Cmd+Enter to send» | una riga di comandi, invio tondo che diventa oro quando c'è testo |
| Menu | titolo 12 px in tono spento con maiuscola iniziale, righe con icona 16 e descrizione 12 px, raggio 12, margine 4 | titoli MAIUSCOLI spaziati («DYNAMIC MODEL SWITCHER (2)»), larghezza 340 | titoli con sola maiuscola iniziale, niente conteggi nel titolo |
| Conversazione | colonna di testo 750 px, paragrafi 14/24, titoli 16/24, codice in linea su bianco 4% raggio 4 | non visibile senza una missione; i turni usano le classi `kp-ag-*` | colonna 750 px, stessi ritmi |
| Pannello laterale | riquadro «Panoramica» largo 318 px, raggio 12, righe 32 px; poi schede in alto con «+» | tre file di schede (Review, Agents, Brain, Skills; poi Review, Live Caps, Models, Mandates, Daemon; poi i file) | una fila di schede; il resto nella pagina «+» |
| Impostazioni | finestra 886x720, raggio 24, indice a sinistra con ricerca, gruppi in card raggio 12 con righe divise da linee bianche al 6%, selettori a pillola | elenco dentro la barra laterale | finestra come Antigravity |
| Personalizzazioni | titolo 18/28, selettore a pillola Marketplace e Installati (fondo bianco 1,5%, attivo 7,5%), ricerca larga 830, card in evidenza 832x248 | store a pagine separate | una pagina con le due schede |
| Automazioni | elenco con prossima e ultima esecuzione; modulo su una colonna di 610 px con «Obbligatorio» in giallo accanto ai campi | workflow con grafo | elenco e modulo semplici; il grafo resta per chi lo vuole |

### Difetti visivi di Kepler visti oggi

- Le etichette della barra laterale stanno a destra e le icone a sinistra: lo sguardo salta.
- Il riquadro «Host workspace controls are available on the local Kepler server.» resta aperto su ogni pagina.
- L'intestazione dell'artefatto nel pannello di destra va a capo («v1 / of / 1» su tre righe) e taglia il nome del file.
- Il menu dei modelli propone «Gemini 4 Hydrogen» come predefinito, anche se Kepler lavora con Claude Code e i modelli del banco.
- Nel codice ci sono nomi di Google: i componenti `AntigravityThreadView` e `AntigravityComposer`, i temi «Antigravity Carbon» e «Antigravity Studio» (`renderer/src/command-center/themes.ts:62`), le classi `ag-*` e `kp-ag-*`. Vanno tolti: Kepler prende la qualità, non il nome.

## Le nostre funzioni in più

Queste restano e vanno messe in mostra nella stessa grafica. Antigravity non le ha.

| Funzione | Dove sta in Kepler | Come si mostra dopo la parità |
|---|---|---|
| **Systemone:** il modello giusto per tipo di lavoro, scelto dal banco | tabella delle rotte (`server/brain/routeTable.ts:142`), scelta per passo (`server/brain/planDispatch.ts:97`), quadro del banco (`server/brain/benchBoard.ts:29`), banco del mattino (`server/brain/morningBench.ts:43`) | il menu del modello mostra «Automatico (banco)» in cima, con il modello scelto per quel tipo di lavoro e i punti; ogni passo dice quale modello l'ha fatto e perché |
| **Controlli che bloccano** gli errori del mese | filtro dei comandi (`../scripts/commandGuard.mjs`, 902 righe, 177 test), regole per verticale (`server/brain/launchPolicy.ts:64`), elenco in `docs/LEZIONI-IN-CONTROLLI.md` | il menu dei permessi ha i quattro livelli, e sotto una riga fissa «Controlli di Kepler sempre attivi»; un comando bloccato compare nel turno come un passo rosso con il controllo che l'ha fermato |
| **Verticali er0s** | dodici verticali (`server/brain/verticals.ts`), skill dei verticali (`server/brain/specialistSkills/`), configurazione (`../scripts/er0sSetup.mjs`) | ogni sottoagente porta il nome del verticale; in «@» i verticali stanno sopra le regole |
| **Herdr** | `server/integrations/herdr.ts`, router delle missioni (`server/autonomous/herdrRouter.ts`) | ogni sottoagente e ogni lavoro in background è un pannello Herdr; dalla scheda si apre il pannello vero |
| **OpenCode e i modelli gratuiti** | rotte del banco con agente e modello (`routeTable.ts:14`), stato dei fornitori (`routeTable.ts:27`) | nel menu del modello, un gruppo «Gratuiti» con lo stato del fornitore (libero, in pausa, fermo) |
| **Coda pesante su un server** | coda ordinata con priorità (`server/brain/proofQueue.ts:71`), prova remota per verticale (`server/brain/launchPolicy.ts:31`) | nella panoramica, la riga «Prove sul server» con posizione in coda e attesa stimata |

## Le 10 differenze più grandi, in ordine di peso

1. **Una sola superficie.** Antigravity tiene barra, conversazione e una panoramica che si apre a schede. Kepler mostra Playground, Agents, Brain, Governor e tre file di schede insieme.
2. **Sottoagenti nella conversazione.** In Antigravity ogni sottoagente è una riga della panoramica e una scheda con il suo compositore. In Kepler stanno in una griglia separata.
3. **Turni piegati.** «Ha lavorato per 14 min, 5 su 5 passi» e il riquadro dei file cambiati rendono leggibile una conversazione lunga. Kepler non li ha nella console.
4. **Menu del modello guidato dal banco.** Antigravity ha un menu chiaro ma fisso. Kepler ha il banco e non lo usa nel menu, che oggi propone modelli Google.
5. **Impostazioni in una finestra.** Antigravity ha una finestra con indice e ricerca. Kepler sparge le impostazioni nella barra laterale.
6. **Compositore compatto.** Una riga di comandi e il ramo scelto prima di partire. Kepler usa 207 px e due file di pulsanti.
7. **Revisione per turno con Push.** Diff in linea, righe nascoste raccolte, ricerca, Push con menu. Kepler ha accetta e rifiuta ma non una scheda di revisione per turno.
8. **Automazioni semplici.** Elenco con prossima esecuzione e un modulo di cinque campi, più la creazione guidata. Kepler ha i workflow a grafo, più potenti e più difficili.
9. **Gettoni coerenti.** Una durata, cinque raggi, una scala di testo senza mezzi pixel. Kepler ne usa il doppio.
10. **Permessi visibili.** Quattro livelli nel compositore. Kepler ha controlli più forti ma invisibili.

## Piano in ondate

Ogni ondata è un ticket in `.scratch/parita/`. Le ondate 1 e 2 vanno prima perché toccano i file di tutte le altre. Le altre si possono fare in parallelo solo se non toccano gli stessi file (scritti in ogni ticket).

| Ondata | Ticket | Cosa porta | Costo |
|---|---|---|---|
| 1 | `.scratch/parita/01-gettoni-e-nomi.md` | gettoni nuovi, via i nomi di Google dal codice, difetti visivi | M |
| 2 | `.scratch/parita/02-guscio-e-barra-laterale.md` | barra del titolo, barra laterale con Fissate e Progetti, pannello a schede | M |
| 3 | `.scratch/parita/03-compositore-e-menu.md` | compositore a una riga, menu modello, permessi, «+», «@», «/», ambiente, ramo | M |
| 4 | `.scratch/parita/04-conversazione-e-passi.md` | turni piegati, riquadro file cambiati, errori del fornitore, coda dei messaggi | M |
| 5 | `.scratch/parita/05-sottoagenti-e-background.md` | panoramica con sottoagenti e lavori in background, schede con compositore | G |
| 6 | `.scratch/parita/06-revisione-e-artefatti.md` | scheda di revisione per turno, diff in linea, artefatti con commenti | M |
| 7 | `.scratch/parita/07-impostazioni-e-scorciatoie.md` | finestra delle impostazioni, scorciatoie, ricerca delle conversazioni, disposizione semplice | G |
| 8 | `.scratch/parita/08-automazioni.md` | pagina delle automazioni, modulo, creazione guidata | M |
| 9 | `.scratch/parita/09-personalizzazioni.md` | Marketplace e Installati in una pagina | M |
| 10 | `.scratch/parita/10-funzioni-nostre-in-vista.md` | Systemone nel menu e nei passi, controlli visibili, coda del server, Herdr dalle schede | M |

Fuori da queste ondate, per dopo: modalità voce, divisione della conversazione, controllo a distanza. Servono dipendenze o permessi nuovi e il sì del titolare.

## Regole per chi esegue

- Mai copiare loghi, icone, nomi o immagini di Google. Si usano il marchio e i temi di Kepler (`docs/brand/`, `renderer/src/command-center/themes.ts`) e le icone già nel repo.
- Testi per le persone brevi, con la sola maiuscola iniziale. Codice e commenti in inglese.
- Bersagli da almeno 44 px e contrasto AAA dove si può: non si copiano i grigi di Antigravity sotto AA.
- Nessuna funzione esistente si toglie. Ogni ticket chiude con l'elenco di cosa c'era e cosa c'è ancora.
- Nessuna dipendenza nuova senza il sì del titolare.

## Fonti

- Analytics Vidhya, guida ad Antigravity 2.0 (maggio 2026): https://www.analyticsvidhya.com/blog/2026/05/google-antigravity-2-0/
- Antigravity, approfondimento delle funzioni di I/O 2026: https://antigravity.google/blog/google-io-2026-feature-deep-dive
- Antigravity, documentazione dei sottoagenti: https://www.antigravity.google/docs/subagents
- Antigravity, registro delle modifiche (automazioni e «Crea con un prompt» dalla 2.24.0): https://antigravity.google/changelog.md
- Antigravity, funzioni della 2.0: https://antigravity.google/docs/features.md
- Antigravity, agenti remoti: https://antigravity.google/docs/remote-agents
- 9to5Google, agenti remoti e modalità voce (6/11/2026): https://9to5google.com/2026/11/06/google-antigravity-remote-agents-voice-mode/
- 9to5Google, disposizione Knowledge Work (9/11/2026): https://9to5google.com/2026/11/09/google-antigravity-knowledge-work/
- Antigravity, Knowledge Work: https://antigravity.google/blog/antigravity-for-knowledge-work/

Nessuna fonte trovata è datata dicembre 2026: le più recenti sono di novembre. L'app vista è la 2.38.0, quindi più nuova delle fonti.
