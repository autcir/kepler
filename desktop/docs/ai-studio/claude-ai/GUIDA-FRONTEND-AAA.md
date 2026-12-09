# Guida Frontend AAA per er0s e per tutte le app future

Versione 1.0 del 30 novembre 2026. Base: er0s-ui-lab, audit dei commit del 29 novembre 2026, riferimenti di prodotto (claude.ai, Linear, Notion).

Questo documento è la fonte unica per costruire, rivedere e consegnare interfacce. Vale per er0s e per ogni app che nascerà dopo. Le regole sono scritte per essere eseguite, non discusse.

> Nota sul termine "AAA". Qui indica lo standard di prodotto: premium, coerente, senza sorprese. Non è una dichiarazione di conformità WCAG livello AAA. Il minimo di accessibilità da rispettare sempre è WCAG 2.2 livello AA.

---

## 1. Come usare questa guida

1. Prima di scrivere codice leggi le sezioni 2, 3 e 4.
2. Per una nuova vista usa la sezione 5 (struttura) e la sezione 6 (stati).
3. Prima di consegnare passa la checklist della sezione 16.
4. Se lavori con Google AI Studio segui la sezione 15, senza eccezioni.
5. Per una nuova app parti dalla sezione 20.

---

## 2. Principi

| # | Principio | Cosa significa in pratica |
|---|---|---|
| 1 | Il CEO non deve mai chiedersi nulla | Il dato è aggiornato? L'azione è partita? Chi l'ha autorizzata? La risposta è sempre sullo schermo. |
| 2 | Una mappa, non un elenco | Ogni vista complessa ha una struttura a sinistra e un contenuto a destra che cambia con la selezione. |
| 3 | Stabilità prima della bellezza | Nessun salto di layout. Un elemento che cambia posto è un difetto. |
| 4 | Un solo modo per fare una cosa | Stesso componente, stesso nome, stessa icona, stesso comportamento in tutta l'app. |
| 5 | Nessuna funzione persa | Una pagina più pulita che perde una funzione è un difetto. |
| 6 | Il backend decide, la UI mostra | Stati, permessi e numeri vengono dal server, mai dedotti dal testo di un modello. |
| 7 | Dire la verità sui dati | Mostra fonte, data, periodo e stato di ogni numero importante. |

---

## 3. Regole non negoziabili

1. Non rimuovere mai una funzione elencata in `ELENCO-FUNZIONI.md` senza un sì scritto del titolare. Confronta prima e dopo a 390 e 1440 px, tema chiaro e scuro.
2. Il contratto API è in sola lettura: `src/lib/*schemas*.ts`, `src/lib/client.ts`, `src/lib/server/proxy-endpoints.ts` e la forma di ogni chiamata `/api`. Un dato mancante si scrive in `RICHIESTE-API.md` e si prova con un mock dichiarato.
3. Solo token del design system. Vietati: hex, `rgb()`, `hsl()`, colori Tailwind generici, spaziature o raggi arbitrari, `font-family` inline. Un valore nuovo entra prima in `design-system/tokens/tokens.json`, poi si rigenera con `bun run build:tokens`.
4. Riusa prima di creare. Se il componente esiste nel design system, si usa quello.
5. Tema chiaro e scuro sono entrambi di prima classe. Gli effetti di tema vivono nel CSS, mai in JavaScript.
6. Mobile first. A 390 px: nessuno scroll orizzontale, bersagli da almeno 44 px, safe area rispettate. Si controllano 390, 768, 1024 e 1440 px.
7. Testi utente in italiano: frasi brevi, parole semplici, niente gergo, niente trattini lunghi, niente punti esclamativi, niente emoji. Codice, identificatori e commenti in inglese.
8. Nessuna nuova dipendenza senza chiedere. Si dice quale e perché, poi si aspetta.
9. Mai segreti, token o dati reali nel codice, in localStorage o nei mock. Mai nomi reali di persone o clienti.
10. Non ripristinare il pannello destro. È stato rimosso: chat, artefatti e documenti si aprono nella loro pagina o finestra.

---

## 4. Design system

### 4.1 Fonte unica

- Token: `design-system/tokens/tokens.json`.
- CSS generato: `design-system/tokens/tokens.css` (comando `bun run build:tokens`, non si modifica a mano).
- Componenti: `design-system/components/`.
- Esempi di pratica: `docs/design/LEZIONI-UI-AGY-2026-11-27.md` e `ui/design-system/rules/design-system.md`.

### 4.2 Famiglie di token

| Famiglia | Uso | Esempi |
|---|---|---|
| Colore | Superfici, testo, bordi, stato | `--color-surface`, `--color-text-muted`, `--color-border`, `--color-glass` |
| Spazio | Distanze e gap | `--space-hairline` (1 px), `--space-1`, `--space-2`, `--space-3` |
| Raggio | Angoli | `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-full` |
| Tipografia | Dimensioni | `--fs-1`, `--fs-2`, `--fs-3` |
| Skeleton | Caricamento | `--color-skeleton-base`, `--color-skeleton-highlight` |
| Larghezze di vista | Layout dedicati | token di larghezza del workspace Browser |

Regola: se ti manca un valore, non lo scrivi nel componente. Lo aggiungi ai token e lo rigeneri.

### 4.3 Componenti del design system

Button, Card, Badge, Input, SearchField, ActionMenu, MenuSelect, FilterPills, Segmented, Switch, TabBar, DataTable, DialogModal, SidePanel, EmptyState, StatCard, SideBySide, Skeleton, BrandMark, CopyButton, Gate, ConfirmActionDialog.

Regole d'uso:

- Le azioni di riga vivono in un solo menu "⋯" (ActionMenu). Mai una fila di bottoni ripetuti.
- Le liste di cose uguali sono righe, non card dentro card.
- Un solo bottone primario per area. Le azioni secondarie sono subordinate.
- I bottoni circolari hanno tutti la stessa dimensione, lo stesso raggio e lo stesso anello di focus.
- Bersaglio minimo 44 px su touch (`pointer: coarse` o schermo stretto).

### 4.4 Divieti da controllare sempre

| Divieto | Dove si nasconde di solito |
|---|---|
| Valori in pixel nelle classi (`py-[6px]`, `gap-[4px]`, `gap-[2px]`, `min-h-[30px]`) | Skeleton, ClientScopeBar, Sidebar |
| Colori scritti a mano | CSS di vista (`overview.css`, `posta.css`) |
| Regole duplicate tra fogli | `globals.css`, `shell.css`, `overview.css` |
| Helper copiati in più file | `isPlainClick`, calcolo dello stagger |

---

## 5. Struttura di una vista

### 5.1 Pattern master-detail (standard di tutta l'app)

Layout: `WorkspaceShell` con classi `bw-*` e `browser-workspace.css`.

- Sinistra: la mappa. Categorie, elementi selezionabili, filtri, ricerca (se ci sono più di 5 elementi).
- Destra: il contenuto che cambia con la selezione. Barra in alto con nome, stato e azioni.
- Mobile (390 px): la mappa diventa un menu a tendina in alto, il contenuto occupa tutto lo schermo.
- Transizione fluida, senza salto di layout.

Eccezione: una lista semplice di impostazioni può restare lineare, ma deve essere pulita, senza duplicati e coerente con il resto.

### 5.2 Contenuto delle viste principali

| Vista | Sinistra (mappa) | Destra (contenuto) |
|---|---|---|
| Browser | Account e profili raggruppati per piattaforma, con stato e ricerca | Sessione live, accesso richiesto o standby, con barra azioni |
| CRM | Clienti con stato e ultimo contatto, ricerca | Scheda: dati, lead, contratti, note |
| Documenti | Cartelle per azienda e tipo (Contratti, Fatture, Presentazioni, Altro) | Anteprima: titolo, data, tipo, Apri, Scarica, Archivia |
| Finanze e Contabilità | Azienda, periodo, valuta, categorie | KPI, grafici, tabelle, registrazioni |
| Agenti | Agenti per reparto | Scheda: ruolo, skill, attività, stato |
| Drive | Struttura cartelle | File della cartella |
| Posta | Cartelle (In arrivo, Inviata, Bozze, Cestino) | Elenco messaggi e lettura |
| Sicurezza, Sistema | Sezioni | Contenuto della sezione |
| Marketplace | Specializzazione, tipo di capability (filtro settore solo nella holding; sui nodi verticali restano solo le skill certificate per quel verticale e i suoi ruoli) | Card e dettaglio della skill |

Finanza e Contabilità sono una cosa sola (11 voci, parti italiane e spagnole in base al paese). Non vanno divise.

### 5.3 Panoramica (palcoscenico)

- Un solo switcher in alto, con le 7 viste: Brain, Approvazioni, Calendario, Attività, Automazioni, Browser, Artefatti.
- Il Brain mostra il grafo vivo di clienti, attività, documenti, persone, agenti e scadenze.
- Il rail in basso è uno stato rapido con azioni, non un secondo menu.
- Nessuna barra chat testuale in Panoramica.
- La voce di er0s ha un orb con quattro stati: ascolto, pensiero, parlato, lavoro.

---

## 6. Stati, caricamento, errori

### 6.1 Gli stati obbligatori

Ogni vista che mostra dati gestisce tutti questi stati.

| Stato | Cosa si vede |
|---|---|
| Primo caricamento | Skeleton con la stessa forma del risultato |
| Aggiornamento | Il dato precedente resta visibile, con un indicatore discreto |
| Vuoto | Dice cosa fare e dove comparirà il contenuto. Mai una pagina bianca |
| Errore | Messaggio nel posto del contenuto, `role="alert"`, con azione per riprovare |
| Dato non aggiornato | Mostra il dato con data e avviso |
| Permesso negato | Dice che è riservato. Si usa «riservato», non «Riprova» |
| Successo | `role="status"`, breve |

Un dato mancante non si mostra mai come zero. Le azioni distruttive passano da una conferma che dice cosa succede davvero.

### 6.2 Skeleton

- Un solo primitivo: `SkeletonBlock`. Un solo contenitore per sezione: `SectionSkeleton`, con forma dedicata (`brain`, `approvals`, `calendario`, `operazioni`, `automations`, `browser`, `crm`, `documenti`, `finanze`, `contabilita`, `marketplace` e le altre).
- Il fallback generico `list` si usa solo per viste davvero semplici.
- La forma del caricamento del codice (`lazy-views.tsx`) e quella del caricamento dei dati (`Gate`) sono la stessa. Altrimenti l'utente vede due layout in sequenza.
- I blocchi sono `aria-hidden="true"`. Ogni sezione ha un solo `role="status"` con un testo per lo screen reader.
- Lo shimmer gira solo con `prefers-reduced-motion: no-preference`. Con animazioni ridotte i placeholder sono statici.
- Lo stagger è deterministico (0..7) e vive in `design-system/components/skeleton-model.ts`, un solo punto.
- Cambio azienda o periodo: mai mostrare i vecchi numeri sotto il nuovo contesto. Le risposte in ritardo di una richiesta superata si scartano.

### 6.3 Contesto sempre visibile

Azienda, periodo e valuta sono visibili prima di approvare, esportare o modificare. Il filtro cliente (ClientScopeBar) deve comparire in modo coerente su tutte le schede di uno stesso gruppo, altrimenti il contenuto si sposta quando si cambia scheda.

---

## 7. Navigazione e gerarchia

### 7.1 Regole

1. Una sola gerarchia: sidebar globale, poi lo switcher o le schede della sezione. Non tre sistemi che dicono la stessa cosa.
2. Una voce ha un nome, un'icona, una destinazione. Stesso nome ovunque.
3. Le icone vengono da `src/components/shell/nav-icons.ts`. Nessuna icona diversa per lo stesso concetto (esempio di difetto trovato: Approvazioni con una icona in nav e un'altra nello switcher).
4. La ricerca globale (Ctrl+K) non duplica le voci già raggiungibili con lo switcher della stessa vista.
5. Le preferenze con più accessi (tema) restano coerenti ovunque.
6. Notifiche e Cerca non devono comparire due volte a schermo su mobile.

### 7.2 Difetti trovati nell'audit (da non ripetere)

| Difetto | Regola che ne deriva |
|---|---|
| "Brain" con due significati (grafo in Panoramica, analisi in Archivio) | Un nome, una cosa |
| Due voci "Collegamenti" in gruppi diversi | Nomi unici in ricerca |
| "Nuova chat" e "Chat" come due risultati per lo stesso modulo | Un modulo, un risultato |
| "Impostazioni" apriva la seconda scheda invece della prima | Ogni voce apre la prima scheda del suo gruppo |
| Artefatti come scheda senza URL né ricerca | Ogni destinazione ha un indirizzo e una voce in ricerca, oppure è dichiarata temporanea |
| Dominio Clienti diviso tra gruppi diversi | Un dominio, un gruppo |
| `isPlainClick` copiato in tre file | Un helper condiviso in `src/lib/nav.ts` |

---

## 8. Chat e Composer (riferimento: claude.ai)

### 8.1 Stato iniziale della chat

- Blocco centrato in verticale e orizzontale, larghezza massima da token.
- Marchio er0s e saluto. Una sola barra in alto.
- Stato in chip (approvazioni in attesa, prossimo evento), non link sottolineati.
- Il microfono sta solo nel composer, mai duplicato nell'header.
- Sotto il composer: «Artefatti recenti» con «Visualizza tutto», fino a 3 card con anteprima. Se non ce ne sono, nessun box vuoto.

### 8.2 Composer

- Textarea con crescita automatica, `resize: none`, altezza massima con scroll interno.
- Dentro il box, a sinistra: `+` con menu (Allega file, Aggiungi contesto, Nuovo artefatto).
- Dentro il box, a destra: dettatura (microfono), voce live (icona onde), invio. L'invio è attivo solo con testo e senza invio in corso.
- Contatore caratteri solo oltre 400.
- Voce attiva: riga compatta nel box, senza cambi bruschi di altezza.
- Fuori dal box, barra di controlli: a sinistra contesto (azienda o progetto), a destra agente o modello ed effort (Rapido, Medio, Profondo, Auto).
- A 390 px la barra va a capo in ordine, senza scroll orizzontale.

File coinvolti: `src/components/chat/Composer.tsx`, `ChatEmpty.tsx`, `ChatPicker.tsx`, `HistoryPopover.tsx`, `ArtifactCard.tsx`, `src/components/views/ChatView.tsx`.

---

## 9. Menu e dropdown (un solo comportamento)

Vale per `ActionMenu`, `MenuSelect`, i selettori del composer e quelli delle viste.

- Posizione dinamica: si apre sopra se sotto manca spazio. Mai fuori schermo.
- Livello (`z-index`) sopra header e barre mobili.
- Chiusura con Esc e con click esterno. Il focus torna al bottone che l'ha aperto.
- Frecce su e giù tra le voci. Hover, focus visibile e voce selezionata (con segno di spunta) uguali ovunque.
- Apertura senza spostare il layout. Animazione breve, solo con animazioni consentite.
- Solo token.

---

## 10. Accessibilità (minimo WCAG 2.2 AA)

- Focus sempre visibile e percorso completo da tastiera.
- ARIA corretta per menu, schede, finestre e pannelli.
- Contrasto almeno AA in tema chiaro e scuro. L'anello di focus usa `--color-info` (`--focus`): mai usare il colore d'accento a basso contrasto su sfondo chiaro per focus, icone piccole o testo.
- Un messaggio di stato non deve rubare il focus. Gli aggiornamenti importanti si annunciano con `role="status"`.
- Lo stato non dipende solo dal colore: testo e, dove serve, icona.
- Un errore che richiede un intervento non sparisce da solo.
- `prefers-reduced-motion` rispettato ovunque: l'animazione esiste solo dove ha un significato (un agente al lavoro, una voce che parla) e vive in `prefers-reduced-motion: no-preference`.
- Bersagli touch da 44 px.
- Il grafo Brain ha alternative: ispettore a lato, scorciatoie da tastiera, testo descrittivo.

---

## 11. Prestazioni

Riferimento web, al 75º percentile degli utenti reali: LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1.

- Carica prima shell, decisioni e dati essenziali. Grafici pesanti e storico dopo.
- Un chunk per vista (`next/dynamic`). Liste lunghe paginate o virtualizzate.
- Ogni dipendenza ha un proprio timeout e un fallback.
- Misura anche le transizioni interne: tempo al primo dato utilizzabile e tempo alla coda decisioni interattiva.
- Animazioni a 60 fps, solo su `transform` e `opacity`.

---

## 12. Dati e fiducia

Ogni numero importante porta con sé:

- formula e perimetro, periodo, valuta;
- fonte e ultimo aggiornamento;
- stato: Verificato, Stimato, Parziale, Non aggiornato, Non disponibile.

Altre regole:

- Pipeline, contratti firmati, fatturato e incassato sono quattro cose diverse.
- Se due fonti non coincidono, si segnala il conflitto e si mostrano le fonti. Non sceglie il modello.
- Drill-down coerente: KPI, definizione, record, fonte.
- Le esportazioni riportano azienda, intervallo, filtri, data e valuta, e rispettano gli stessi permessi della vista.
- PostgreSQL (`pgvector` + RLS) è l'unica fonte di verità per stato operativo e memoria semantica; nessun recupero contestuale può stabilire un saldo o lo stato di una decisione.

---

## 13. Agenti, approvazioni e governance

- Un solo nucleo (`er0s`) governa proposte, verifiche e autorizzazioni; i runner degli agenti (`er0s-agents`) eseguono solo dentro il mandato assegnato.
- Ogni agente ha un mandato: azienda, ruolo, strumenti, budget, scadenza, limiti.
- Proposta, verifica e autorizzazione sono separate. Chi propone non si approva da solo quando la policy lo vieta.
- L'approvazione è legata al contenuto esatto. Se cambia qualcosa di rilevante va richiesta di nuovo.
- Stati governati dal server: proposto, in revisione, approvato, in esecuzione, eseguito, verificato, con percorsi per rifiuto, blocco, annullamento e fallimento.
- «Eseguito» e «ha funzionato» sono due stati diversi.
- Retry con chiave di idempotenza: se l'esito è incerto si riconcilia prima di riprovare.
- Controlli visibili: pausa per agente, azienda o connettore, limiti di spesa, escalation umana.
- Storico consultabile: mandato, versione della policy, prove, approvatore, tentativi, costo, esito.
- In arrivo: CEO giudice con voti accanto alle approvazioni, proposte di regole, classi approvabili dal giudice.

---

## 14. Responsive

- Il contenitore decide, non lo schermo (`@container`).
- Larghezze di controllo: 390, 768, 1024, 1440 e 1920 px.
- A 390 px: nessuno scroll orizzontale (`scrollWidth <= innerWidth`), mappa in menu a tendina, composer pulito.
- Elementi flottanti (orb voce, HUD) non devono coprire azioni o celle di calendario. A riposo si compattano.
- Safe area di iOS e Android rispettate.

---

## 15. Lavorare con Google AI Studio

### 15.1 Regola d'avvio

Il frontend grafico lo costruisce AI Studio, ma si parte sempre dalla versione principale (`main`) aggiornata di er0s, mai da un laboratorio non allineato. Prima di caricare qualunque cosa, sincronizza `er0s-ui-lab` con `main` di er0s. Se carichi il laboratorio così com'è, cancelli lavoro già fatto.

### 15.2 Già fatto su er0s main: non rifare, non cancellare

- Finanza e Contabilità unificate (11 voci, IT/ES).
- Pannello destro rimosso.
- Panoramica senza il vecchio blocco chat, sistemata su telefono.
- Approvazioni che si aggiornano da sole, titoli anagrafiche con il nome del cliente.
- «Riservato» al posto di «Riprova», testi italiani con accenti, pulsanti da 44 px.
- Market con i ruoli giusti, Lead senza errore, libreria modelli.
- Scheda cliente con profilo fiscale e WhatsApp.
- Contabilità con la riga «Azienda in Sibill» e Banca che accetta PDF.
- Pulsante per collegare Sibill dal navigatore di er0s.

### 15.3 In arrivo: prevedere lo spazio

Sito pubblico rifatto, check-up SRL con pagina dello studio, finestra «Voce e intelligenza di Google», voce del server nelle impostazioni, CEO giudice con voti, proposte di regole, rapporto di sicurezza nel Market, artefatti interattivi isolati (`artefatti-aaa`), Google Workspace via MCP, intelligenza di mercato (fonti, opportunità, esperimenti), sistema operativo aziendale (`company-os`).

### 15.4 Da costruire (priorità)

1. Portale clienti: accesso con Google, «mandami un nuovo link», password, home cliente con documenti, scadenze e richieste, da 390 a 1920 px.
2. Schermate che hanno solo le rotte: matrice regole del check-up (modifica e pubblicazione), classi approvate dal giudice, registrazione acconto cliente nuovo, scelta della voce, lezioni e proposte di regole.
3. Nuovi moduli backend in arrivo: le 4 viste di `company-os` (contratti dei ruoli, soglie per classe, misure di gestione, decisioni con ipotesi), viste di intelligenza di mercato, collegamenti Google MCP e uso dei nuovi artefatti interattivi (compresa la lavagna stato della holding).
4. Revisione grafica di ciò che è stato fatto senza vederlo: Archivio, finestra Sibill, finestra Google, esito del check-up.

### 15.5 Come si scrive un prompt per AI Studio

Un prompt lungo e filosofico fa divagare il modello. Usa questo formato:

1. Una riga di obiettivo.
2. Compiti numerati, in ordine, uno per componente o vista.
3. Per ogni compito: file, cosa deve fare, cosa deve mostrare nel caso vuoto.
4. Un blocco «NON FARE» con i vincoli.
5. Consegna: file modificati, esito dei quattro controlli, conferma visiva a 390 e 1440 px, chiaro e scuro.
6. Niente audit, niente tabelle di gravità, niente conferme intermedie.

Allega sempre uno screenshot di riferimento quando chiedi un allineamento visivo.

### 15.6 Consegna

1. A ogni compito chiuso, esporta su GitHub con un messaggio chiaro.
2. Il lavoro entra in un ramo `lavoro/<nome>` di er0s (decisione 0040), con il gate verde e le foto prima e dopo a 390 e 1440 px in tema chiaro e scuro.
3. Passa dalla coda di integrazione (`scripts/coda.sh`) ed entra in `main` solo dopo l'approvazione del titolare.

### 15.7 Modello base per i prompt di sessione

```text
Lavora sul repository `er0s-ui-lab` allineato a er0s main.
Non spiegare. Non fare audit teorico. Non sovrascrivere nulla di già su main. Esegui.

COMPITI
1. <file>: <cosa fare>. Caso vuoto: <messaggio>.
2. <file>: <cosa fare>.

REGOLE
- Solo token. Pulsanti >= 44 px. 390 px senza scroll orizzontale.
- Skeleton dedicato, non il fallback generico.
- Testi in italiano, senza trattini lunghi.

CONTROLLI
bun run typecheck, bun run lint, bun run test, NODE_ENV=production bun run build.

CONSEGNA
File modificati, esito dei 4 controlli, conferma visiva 390 e 1440 px (chiaro e scuro).

NON FARE
Non toccare src/lib/*schemas*.ts, src/lib/client.ts, src/lib/server/proxy-endpoints.ts.
Non rimuovere funzioni di ELENCO-FUNZIONI.md. Non aggiungere dipendenze.
```

---

## 16. Checklist di rilascio

Ogni schermata, prima di essere considerata chiusa.

1. Struttura: ha una mappa a sinistra e un contenuto a destra, oppure è dichiarata semplice.
2. Stati: caricamento, aggiornamento, vuoto, errore, dato vecchio, permesso negato.
3. Skeleton: dedicato e uguale tra caricamento del codice e dei dati.
4. Token: nessun valore scritto a mano (cerca `px]`, `#`, `rgb(`).
5. Componenti: nessun duplicato di pattern già nel design system.
6. Navigazione: nome, icona e destinazione coerenti, nessuna voce doppia.
7. Menu: aprono, chiudono e si muovono come da sezione 9.
8. Accessibilità: tastiera completa, focus visibile, contrasto AA, animazioni ridotte.
9. Responsive: 390, 768, 1024, 1440 px, chiaro e scuro, zero scroll orizzontale.
10. Stabilità: nessun salto di layout nel passaggio tra viste e tra caricamento e contenuto.
11. Funzioni: ogni voce di `ELENCO-FUNZIONI.md` per quella pagina è ancora presente.
12. Contratto: nessun file di schema o client toccato.
13. Test: `typecheck`, `lint` (zero warning), `test`, `build` con `NODE_ENV=production`.
14. Console: zero errori, zero risposte HTTP 400 o superiori inattese.
15. Testi: italiano, brevi, senza gergo.

Nota sui controlli: il test `src/lib/server/proxy-endpoints.test.ts` legge un file del monorepo (`crates/er0s-web/src/lib.rs`) che nel laboratorio non esiste. L'errore è atteso e non va risolto toccando il contratto. La build va lanciata con `NODE_ENV=production`, altrimenti Next.js può fallire il prerender di `/_global-error`.

---

## 17. Lezioni dell'audit del 29 novembre 2026

| Cosa è successo | Regola |
|---|---|
| Due skeleton in sequenza (codice e dati) per la stessa vista | Stessa forma ai due livelli |
| Valori in pixel nelle classi dello skeleton | Solo token, anche nei componenti interni |
| Helper di stagger duplicato | Un solo modulo condiviso |
| Pannello destro smontato ma ancora nel codice | Il codice non montato si rimuove nello stesso intervento |
| Variabile CSS definita solo nel file rimosso (`--kp-cols`) | Prima di cancellare un foglio, cerca chi usa le sue variabili |
| Lista profili browser duplicata tra più componenti | Una sola responsabilità per componente |
| Tre punti di controllo della voce (orb, widget globale, pannello) | Un solo punto principale, gli altri sono scorciatoie dichiarate |
| Il laboratorio ha cancellato lavoro già fatto su main | Sempre sincronizzare da main prima di consegnare |

---

## 18. Stato delle viste e backlog

### 18.1 Allineate al pattern master-detail

Browser, CRM (clienti e lead), Documenti, Finanze, Contabilità, Agenti e permessi skill, Drive, Posta, Brain Analytics, Access e Modelli, Connessioni, Sicurezza, Sistema (chiavi e webhook), Supporto, Siti, Vendita, Abbonamenti, Contratti, Piani, Produzioni, Contenuti, Marchi e canali social, Piano Marketing, Notifiche, Archivio studio, Impostazioni studio, Panoramica holding, WhatsApp, Attività, Calendario, Scheda organizzazione, Onboarding.

### 18.2 Note aperte

- Vendita, Abbonamenti e Drive non hanno ancora le rotte nel server finto: layout e skeleton sono pronti, il contenuto arriva con il backend.
- Il dettaglio di Chat e Composer (sezione 8) va applicato e verificato.
- Le schermate della sezione 15.4 sono da costruire.
- Le 12 rotte nuove del check-up e della finestra Google non hanno ancora un comando per gli agenti: da aggiungere dopo.

### 18.3 Richieste al server

Le richieste di dati si scrivono in `RICHIESTE-API.md` con: pagina e funzione, cosa manca, esempio di risposta in snake_case, numero di righe attese, alternativa con i dati di oggi, se è stato aggiunto al server finto. Convenzioni: liste in `{ "data": [...] }`, errori in `{ "error": { "code", "message" } }`, importi in centesimi interi, date ISO 8601, id come stringhe, paginazione con `next_cursor`.

Pulizia pendente: la richiesta R-04 (presenze e dati per il pannello destro) non serve più e va tolta.

---

## 19. Marketplace di Skills, MCP e Plugin

Obiettivo: un App Store delle competenze professionali degli agenti, sul modello delle Agent Skills (pacchetti di conoscenza, procedure e script che danno a un agente una competenza specifica).

### 19.1 Tre assi di navigazione

| Asse | Esempi |
|---|---|
| Settore professionale | Immobiliare, Hospitality, Legale, E-commerce, Sanità, Turismo, Finanza |
| Specializzazione tecnica | RAG, Browser, OCR, Email, CRM, SEO, Analisi dati, Voce |
| Tipo di capability | Skill, Tool MCP, Plugin, Workflow, Agente |

### 19.2 Card e dettaglio

Ogni card risponde in cinque secondi a tre domande: cosa fa (il risultato, non la tecnologia), per chi, cosa serve per attivarla.

- Card: nome, icona, tipo, una riga di risultato, badge «Richiede connessione», azione «Attiva» o «Dettagli».
- Dettaglio: descrizione breve, «Cosa serve» (connettori, permessi, dati), «Come funziona» (3-5 passi), azione «Attiva» o «Collega prima».
- Vuoto: «Nessuna skill per questa combinazione».
- In arrivo: rapporto di sicurezza per ogni voce del Market.

---

## 20. Modello per una nuova app

Per ogni app futura, nell'ordine:

1. Copia `design-system/` (token e componenti). Non crearne uno nuovo.
2. Crea `AGENTS.md`, `AI-STUDIO.md`, `ELENCO-FUNZIONI.md`, `RICHIESTE-API.md` e `BRIEF.md` con le stesse regole di questa guida.
3. Disegna la mappa delle viste: per ciascuna, struttura master-detail oppure semplice.
4. Definisci prima gli stati (sezione 6) e gli skeleton dedicati.
5. Costruisci shell, navigazione e ricerca globale con un solo nome per voce.
6. Costruisci composer e menu secondo le sezioni 8 e 9, se l'app ha una chat.
7. Aggiungi i test di modello (come `*-workspace-model.test.ts`) per ogni vista, con la logica separata dal componente.
8. Passa la checklist della sezione 16 a ogni consegna.

### 20.1 Struttura consigliata

```text
design-system/
  tokens/tokens.json        # unica fonte
  tokens/tokens.css         # generato
  components/               # componenti riusabili e skeleton-model.ts
src/
  app/                      # globals.css, shell.css
  components/
    shell/                  # sidebar, tabs, ricerca, nav-icons
    views/                  # una vista per file + *-workspace-model.ts (+ test)
    chat/                   # composer, chat vuota, menu
    overview/               # palcoscenico
  lib/                      # schemi e client (sola lettura)
  lab/                      # server finto per le prove
docs/                       # regole UI e design system
```

---

## 21. Glossario rapido

| Termine | Significato |
|---|---|
| Master-detail | Mappa a sinistra, contenuto a destra |
| Skeleton | Segnaposto con la forma del contenuto in caricamento |
| Gate | Componente che mostra caricamento, errore o contenuto in base allo stato di una risorsa |
| CLS | Spostamento imprevisto del layout durante il caricamento |
| Token | Valore di design con nome (colore, spazio, raggio) |
| Idempotenza | Rieseguire lo stesso comando non crea un secondo effetto |
| Giudice CEO | Agente che dà un voto alle approvazioni secondo classi approvate |
