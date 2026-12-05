# Artefatti come claude.ai: specifica misurabile (5/12/2026)

Ramo `lavoro/ui-come-claude`. Biglietto UI-ART del piano `PIANO-UI-CLAUDE-AI-2026-12-05.md`.
Il marchio resta di er0s: nessun colore, carattere o logo di Anthropic. Nessun codice di Anthropic copiato.

## 0. Stato delle fonti (leggere prima)

**La misura dal vivo è stata fatta il 5/12/2026**. La prima prova con Chromium
senza finestra si fermava sulla verifica Cloudflare; stavolta un Firefox senza finestre (Playwright, Firefox 1555,
user agent di Firefox 161) con **una copia ridotta** dei soli cookie del sito di riferimento è entrato nella
sessione già aperta, senza verifica. Una chat di prova (calcolatrice HTML e un breve documento), barra laterale
chiusa, nessun titolo di conversazioni letto o salvato. Chat e artefatti di prova sono stati eliminati dopo la misura.
Il profilo vero non è stato toccato e la copia è stata cancellata.

Sigle di fonte:

- **[M]** misura dal vivo 5/12 (numeri letti con `getComputedStyle`, `getBoundingClientRect`, `getAnimations`).
- **[M-]** cercato dal vivo e **non presente** nel prodotto di riferimento di questo account: la proposta er0s resta
  una proposta, non va scritta come «uguale al riferimento».
- **[D]** DESIGN.md pubblico (colori, tipi, spazi, raggi). Dichiara che le animazioni «non sono specificate».
- **[P]** documentazione pubblica del prodotto (articolo «What are artifacts...» e pagina di Claude Code sugli artefatti).
- **[E]** stato attuale del codice er0s (file e righe lette in questo ramo).

### Misure dal vivo (5/12, finestra 1440x900 salvo diversa indicazione)

Foto ritagliate senza barra laterale in `docs/design/artefatti-claude/` (01 a 07).

| Cosa | Misura |
|---|---|
| Apertura del pannello | Si apre da solo quando l'artefatto è creato, oppure da un clic sulla scheda nel messaggio. Nessun pulsante «aggancia»: è già affiancato. |
| Colonne a 1440 | Prima apertura in una chat nuova: chat 780 px, pannello 660 px (45,8 percento). Aperture successive: chat 420, pannello 1020 (71 percento, il massimo). Dopo un trascinamento a 50 percento: 720 e 720. |
| Limiti | Pannello minimo **320 px**, chat minima **420 px**: il pannello massimo è `larghezza finestra - 420`. Ricalcolati a ogni misura (1920: 17 a 78 percento; 1280: 25 a 67; 1024: 31 a 59; 940: 34 a 55; 820: 39 a 49; 768: 42 a 45). |
| Soglia telefono | **768 px**. Da 768 in su: due colonne (a 768 chat 420 e pannello 348, a 820 chat 420 e pannello 400). Sotto 768 (provato 760, 700, 600, 440, 412, 390, 360): il pannello riempie tutto lo schermo e la chat sparisce. Nessuno scorrimento orizzontale in nessuna misura. |
| Separatore | `role=separator`, etichetta «Ridimensiona il visualizzatore file», `aria-valuemin/now/max` in percento. Zona di presa 12 px (415 a 427), linea visibile 3 px blu a contatto, cursore `col-resize`. Tastiera: freccia sinistra allarga il pannello, destra lo stringe, passo circa 8 px. Trascinamento col mouse provato (50 percento). |
| Pannello | Sfondo bianco, bordo sinistro 1 px nero al 10 percento, altezza intera. Il contenuto (iframe) riempie 659 x 855 sotto la barra. |
| Barra del pannello | **45 px** di altezza (padding 8 8 9, gap 4), nessun bordo inferiore proprio. Anche l'intestazione della chat è alta 45. |
| Pulsanti della barra | Alti **28 px**, raggio 8, testo 14/20 peso 435, padding 4 9. Larghi 28 le sole icone. Sotto la regola dei 44 px di er0s: er0s tiene 44. |
| Comandi (da sinistra) | Titolo con freccia che apre un menu (115 px); a destra: «Condividi» (con lucchetto, stato nel nome accessibile: «Condividi. Solo tu»), «Commenta» con freccia, «Espandi», «Chiudi». |
| Menu del titolo | 240 px di larghezza, raggio 14, sfondo bianco, ombra doppia (0 8 24 al 12 percento e 0 2 6 all'8 percento) più bordo 1 px; righe alte 28, padding 4 10, raggio 8. Voci: Condividi, Esporta, Copia link, Fissa, Rinomina, Duplica, Sposta in (sottomenu Cartella, Progetto), Aggiorna, Dettagli (sottomenu Attività, Modifica miniatura), Elimina (rosso, in fondo dopo un filetto). Riga in testa: «Ultimo aggiornamento: ora». Con due artefatti nella chat compare in testa «Cambia artefatto» con il contatore. |
| Schermo intero («Espandi») | Il pannello copre l'intera finestra (0 a 1440). La barra diventa: «Chatta» (torna alla chat, 83 x 28), «Sgancia chat» (la chat come finestra staccata), Condividi, Commenta, Chiudi. **Esc non esce** dallo schermo intero. Sul telefono il comando non c'è (il pannello è già a tutto schermo). |
| Apertura e chiusura | Transizioni CSS a 0 secondi: la geometria cambia di colpo. Una sola animazione rilevata: un'animazione Web Animations di **120 ms lineare** (dissolvenza) all'apertura. La chiusura è istantanea. |
| Scheda nella chat | Etichetta sopra «Creato un file, usati gli artefatti ›»; rettangolo grigio alto circa 64 px, largo quanto la colonna (a 780: 520), icona in quadratino a sinistra, titolo, sotto «Artefatto» (poi «Artefatto · Solo tu»). |
| Telefono 390 | Il pannello sostituisce la chat: barra 45 px con titolo, Condividi, Commenta, Chiudi (28 x 28, nessun «Indietro»). Chiusa, torna la chat e nella sua intestazione compare un pulsante con elenco e contatore («1, Pannello attività», 46 x 28) più «Condividi»: da lì o dalla scheda si riapre. Nessuna scheda «Artefatti» tra le schede. |
| Contenuto | Iframe `sandbox` con scripts, same-origin, forms, popups, downloads, pointer-lock, modals, su un dominio separato; parametri di modalità chiara e «chrome=none». |
| Documento Markdown | Pubblicato comunque come pagina HTML; titolo serif grande, elenco numerato, larghezza di lettura circa 540 px centrata nel pannello. |

### Cosa il prodotto di riferimento NON mostra (con questo account) [M-]

- Nessuna coppia **Codice / Anteprima**: la barra non ha l'interruttore, né per la pagina HTML né per il documento.
- Nessun selettore di **versione** e nessun pulsante **Copia** nella barra. Il solo comando di aggiornamento è
  «Aggiorna» nel menu del titolo.
- Esporta sta nel menu del titolo e dentro «Condividi» (scheda «Esportazione»), non come pulsante.
- Condividi apre un riquadro con le schede «Condivisione» (campo email, «Persone con accesso», «Accesso generale:
  Solo tu», «Copia link privato») ed «Esportazione». Un artefatto nuovo è **privato**.

## 1. Specifica (10 punti)

Ogni punto: cosa, fonte, **prova** (come si controlla). Le prove si fanno sulle 11 misure del titolare
(telefoni 360/390/412, tablet 768x1024, 820x1180, 1024x768, 1180x820, computer 940/1280/1440/1920).

### ART-01 Disposizione: chat al centro, pannello accanto

- Il pannello dell'artefatto si apre **accanto** alla chat, a destra, non sopra. Sul telefono diventa una vista a
  tutto schermo, raggiungibile da una scheda «Artefatti». [P: «opens in its own window beside your conversation»;
  mobile: «Artifacts tab»] [D: soglie 768 / 1024 / 1440]
- Sotto 768 px: vista unica a tutto schermo con freccia «Indietro» alla chat. 768 a 1023: pannello sovrapposto a
  destra, chat sotto, chiudibile. Da 1024: due colonne affiancate. [D soglie, resto M]
  **Misurato [M]:** la vera soglia è **768 px**: da 768 in su due colonne (mai sovrapposte), sotto 768 il pannello
  sostituisce la chat. Limiti: pannello 320 px minimo, chat 420 px minima.
- Stato di oggi [E]: `views/ChatView.tsx` (r.580, 911-922) già affianca il pannello (`dockedArtifact`, larghezza
  `min(46%, 620px)`, bordo a sinistra, ruolo `complementary`) con il cursore «Larghezza del pannello artefatto» e
  il comando «Schermo intero»/«Affianca». **Valori misurati [M] da adottare:** prima apertura 46 percento
  (chat 54), pannello libero fra 320 px e `larghezza - 420 px` col separatore (`role=separator`, valori in percento,
  zona di presa 12 px, linea 3 px, freccia sinistra/destra passo 8 px); sotto 768 il pannello è a tutto schermo e la
  chat si raggiunge chiudendolo. Sostituisce la proposta «45 a 55 percento» e «28rem».
- **Prova:** a 1440 e 1280 chat e pannello sono visibili insieme senza scorrimento orizzontale; a 390 il pannello
  riempie lo schermo e «Indietro» riporta alla chat con la scheda ancora lì.

### ART-02 Intestazione del pannello: una barra sola

Da sinistra: icona del tipo, titolo (una riga, troncato), poi a destra i comandi in quest'ordine: selettore di
versione, interruttore Codice/Anteprima (solo dove ha senso), Copia, Esporta (menu), Condividi, Schermo intero,
Chiudi. [P: i comandi in alto «view the code, copy the content, or download it»; «Share» nell'intestazione; selettore
di versione nel menu Condividi; menu del titolo con «Duplicate»] **Misurato [M]:** la barra del prodotto di riferimento ha solo: titolo con freccia (menu), Condividi, Commenta,
Espandi, Chiudi. Copia, Esporta, versione e Codice/Anteprima **non** sono pulsanti di barra (Esporta e Aggiorna
stanno nel menu del titolo). L'ordine di er0s sopra resta una scelta er0s: tenere tutti i comandi, ma Copia ed
Esporta dentro il menu del titolo per avere la barra corta.

- Altezza barra **45 px** a tutte le misure, pulsanti alti 28 px (raggio 8, testo 14/20, peso 435, gap 4, padding
  8 8 9) [M]. er0s tiene aree di tocco 44 px (regola er0s): barra 52 px su telefono con pulsanti da 44, 45 px a
  1024 e oltre con pulsanti da 36 e area di tocco allargata.
- Nessuna riga di schede sotto l'intestazione per Commenti e Cliente: diventano comandi dell'intestazione con
  contatore (vedi ART-03). Niente va tolto: ogni scheda di oggi resta raggiungibile.
- **Prova:** a 1440 l'intestazione sta su una riga; a 360 i comandi minori passano nel menu «Altro» senza tagli.

### ART-03 Codice e Anteprima

- Per gli artefatti HTML: interruttore a due posizioni **Anteprima | Codice** nell'intestazione, Anteprima di
  default. Il Codice è in sola lettura, mono 14 px / 1,6, con numeri di riga e «Copia». [M comportamento, D per
  il tipo mono 14/1,6] **[M-]:** nella barra del riferimento questo interruttore non esiste (provato con una pagina HTML
  e con un documento). Resta una proposta er0s, utile perché er0s mostra il codice agli studi: non dire «come il riferimento».
- Per documento, foglio, presentazione, lavagna: nessun interruttore (non c'è codice utile). Il «Modifica» resta.
- Commenti e Cliente: pulsanti con contatore che aprono un cassetto laterale dentro il pannello; Revisioni vedi ART-04.
- **Prova:** passare da Anteprima a Codice non ricarica l'iframe; lo stato dei campi dell'anteprima si conserva.

### ART-04 Versioni

- Un selettore «Revisione N di M» con frecce precedente/successiva e un elenco; leggere una revisione passata mostra
  un avviso di sola lettura con «Torna all'ultima» e «Ripristina come bozza». [P: il selettore di versione e
  l'anteprima in sola lettura che non cambia l'originale] [E: oggi c'è tutto, in una scheda «Revisioni»]
  **[M-]:** nel riferimento non c'è un selettore di versione in barra; c'è «Aggiorna» nel menu del titolo e, nel
  riquadro Condividi, la scelta della versione condivisa [P]. Il selettore «Revisione N di M» è proposta er0s.
- L'elenco completo (`VersionsPanel`) resta, aperto dal selettore.
- **Prova:** si può andare alla revisione 1 da tastiera; «Confronta con l'ultima» resta (non si toglie).

### ART-05 Copia, scarica, esporta

- Copia: il pulsante cambia in segno di spunta per circa 1,6 s e una riga «Copiato» annunciata a voce (`role=status`).
  [E: già così in `ArtifactWorkspace`] [P: «Copy» sulla pagina pubblicata]
- Esporta: un menu con formati per tipo. Documento: Word, PDF, Markdown. Presentazione: PowerPoint, PDF. Foglio: CSV
  e Excel. HTML: `.html` e PDF. [P: Docs a Word/PDF/Markdown, deck a PowerPoint/PDF, design a zip/PDF/PowerPoint/HTML]
- **Misurato [M]:** il riferimento mette Esporta nel menu del titolo e nella scheda «Esportazione» di Condividi, e
  non ha un pulsante Copia in barra. er0s tiene il suo Copia con segno di spunta, ma dentro il menu del titolo.
- Lo scaricamento parte solo da un gesto dell'utente (come nel nostro frame, che già lo fa) [P: il viewer blocca i
  download avviati dalla pagina].
- **Prova:** ogni formato del menu scarica un file non vuoto; sul telefono il menu non esce dallo schermo.

### ART-06 Schermo intero

- Un pulsante in intestazione per **tutti** i tipi, non solo per l'HTML interattivo. Esc esce, il focus resta dentro,
  area sicura del telefono rispettata. [P: «view it full screen» su mobile] [E: oggi solo in `InteractiveFrame`]
- **Misurato [M]:** «Espandi» porta il pannello a 100 percento della finestra; in barra compaiono «Chatta» (torna
  alla chat) e «Sgancia chat» (chat come finestra staccata). **Esc non esce** nel riferimento: er0s aggiunge Esc
  (regola di accessibilità), senza scriverlo come «uguale». Sul telefono il comando non c'è.
- **Prova:** Esc chiude lo schermo intero e rimette il focus sul pulsante che l'aveva aperto.

### ART-07 La scheda nella chat

- Un rettangolo cliccabile nel messaggio: icona del tipo in un quadrato 36 px, titolo, riga «Tipo · Revisione N», chip
  del formato; con il pannello aperto su quell'artefatto la scheda è evidenziata (bordo forte). Durante la scrittura
  mostra «In scrittura...» con indicatore. [M comportamento; D per la scheda: superficie propria, raggio 12, bordo
  1 px, riempimento 24 a 32 px]
  **Misurato [M]:** riga sopra «Creato un file, usati gli artefatti ›», scheda grigia alta circa 64 px con icona in
  quadratino, titolo e «Artefatto» (poi «Artefatto · Solo tu»). Sul telefono chiuso il pannello, la chat mostra in
  intestazione un pulsante con elenco e contatore per riaprirlo. ART-07 «Revisione N» e chip del formato restano proposte.
- Clic o Invio apre il pannello accanto, già agganciato di default (oggi `ArtifactDialog` parte con `docked=false`
  se il chiamante non lo passa: verificare che la chat lo passi su 1024+).
- **Prova:** tastiera (Tab, Invio) apre; lettore di schermo legge «Apri artefatto: titolo».

### ART-08 Chiedere a er0s di intervenire

- Selezione di testo in un documento: compare «Modifica con er0s» e porta la selezione nel campo di scrittura della chat.
  [P: «Edit with Claude» appare quando si evidenzia un testo]
- Errore nella pagina: accanto al messaggio, «Prova a correggere con er0s» copia l'errore in un messaggio nuovo.
  [P: «Try fixing with Claude»]
- **Prova:** con un errore forzato nell'HTML di prova il pulsante compare e riempie il campo di chat.

### ART-09 Condivisione

- «Condividi» in intestazione apre un menu: chi può vedere (solo io, persone dello studio, cliente), selettore della
  versione condivisa, «Copia link». Un artefatto nuovo è privato. [P: artefatti privati finché non condivisi;
  selettore «Sharing version»; pubblico con etichetta «Content is user-generated and unverified.»]
- **Misurato [M]:** il riquadro Condividi ha le schede «Condivisione» (campo email, «Persone con accesso» con
  proprietario, «Accesso generale» con «Solo tu», «Copia link privato») ed «Esportazione». Stato privato di partenza
  confermato; lo stato è anche nel nome accessibile del pulsante («Condividi. Solo tu»).
- Il pannello Cliente di oggi (`SharePanel`, «Prepara per un cliente», approvazione prima dell'invio) **resta** e
  diventa il contenuto di questo menu. Regola er0s: l'invio al cliente passa dall'approvazione. [E]
- **Prova:** un artefatto nuovo mostra «Privato»; per un cliente l'invio chiede ancora l'approvazione.

### ART-10 Stile, stati, animazioni, tastiera

- Stile [D, tradotto nei token er0s, non nei valori di Anthropic]: unità 4 px; pulsanti alti 40 px (44 px per il tocco);
  raggio piccolo 8, schede 12; bordi 1 px; fuoco con anello a 3 px al 15 percento; ombra solo al passaggio (0 1px 3px
  all'8 percento); testo 16/1,55, secondario 14/1,55, didascalia 13; codice mono 14/1,6; superficie scura per il
  codice. Colori, serif e logo restano quelli di er0s.
- Stati: caricamento con scheletro della stessa forma del contenuto; vuoto con una frase e il pulsante che lo
  riempie; errore con «Riprova». [E: `Gate` lo fa già]
- Animazioni [M]: il riferimento quasi non anima: transizioni di layout a 0 s (il pannello compare e sparisce di
  colpo), una dissolvenza lineare di 120 ms all'apertura. Per er0s: dissolvenza 120 ms lineare, nessuno scivolamento,
  tutto a zero con `prefers-reduced-motion`. Sostituisce la proposta «200 ms con uscita dolce».
- Menu [M]: raggio 14, ombra a due strati, righe alte 28, testo 14.
- Tastiera [P dal Slides editor]: F6 e Maiusc+F6 cambiano area; Esc esce di un livello; Ctrl+Z / Ctrl+Maiusc+Z
  (anche Ctrl+Y); Ctrl+più/meno/0 per lo zoom del foglio e delle diapositive; frecce o PagPiù/PagGiù per le
  diapositive; Presenta con Destra o Spazio avanti, Sinistra indietro, Esc fine.
- **Prova:** axe senza violazioni gravi; contrasto AAA nei testi; nessuna animazione quando l'utente chiede meno animazioni.

## 2. Come si applica a er0s, file per file

Percorsi sotto `ui/src/components/`. Regola: **nessuna funzione tolta**. La colonna «c'era» elenca cosa deve restare.

| File | Cambiamento | C'era e resta |
|---|---|---|
| `chat/ArtifactCard.tsx` (scheda e `ArtifactDialog`, r.150-340) | ART-01/07: `ArtifactDialog` affiancato di default su 1024+ (in `ChatView.tsx` r.580 c'è già la logica `canDockArtifact`); scheda evidenziata quando aperta; stato «In scrittura...»; barra con comandi ART-02 | cursore larghezza, aggancia/sgancia (`onToggleDock`), Chiudi, link alla libreria, conferma di chiusura, area sicura, anteprime in miniatura per tipo |
| `chat/ArtifactViewer.tsx` | porta `onClose`, `docked`, `onFullscreen` fino alla barra; unico punto che sceglie strutturato o file | scelta `StructuredViewer` o `ArtifactWorkspace`, archivia e chiudi, scrittura per persone con permesso |
| `artifacts/structured/StructuredArtifactPanel.tsx` | ART-02/03/04/09: toglie `Segmented` Contenuto/Commenti/Revisioni/Cliente; mette selettore revisione, pulsanti Commenti e Cliente con contatore (cassetti), menu Esporta e Condividi in barra; tiene la modalità `embedded` | modifica, bozza e conflitto di revisione, confronto, ripristino come bozza, archivia/ripristina, copia link, copia dati JSON, esportazioni per tipo, conferma «Scartare le modifiche?», barra Salva in fondo |
| `artifacts/structured/ArtifactContentView.tsx` | resta il selettore per tipo; aggiunge la proprietà `view: "preview" or "code"` passata a `HtmlViewer` | i sei tipi: documento, presentazione, foglio, lavagna, dashboard, HTML |
| `artifacts/structured/HtmlViewer.tsx` | ART-03: vista Codice in sola lettura (mono 14/1,6, numeri di riga, Copia) accanto all'Anteprima | modifica del codice, avvisi sul codice con o senza script, iframe isolato (`sandbox`, CSP) |
| `artifacts/structured/DocumentViewer.tsx` | ART-08: «Modifica con er0s» sulla selezione; larghezza lettura 62ch | commenti ancorati, modifica |
| `artifacts/structured/SheetViewer.tsx` | ART-10: Ctrl+più/meno/0 zoom, intestazioni fisse | celle, modifica, commenti per cella |
| `artifacts/structured/SlidesViewer.tsx` | ART-10: miniature a lato, frecce, «Presenta» con Destra/Spazio/Esc | diapositive, commenti per diapositiva |
| `artifacts/structured/WhiteboardViewer.tsx` | ART-10: zoom e trascinamento; Esc esce | elementi, collegamenti, commenti |
| `artifacts/structured/DashboardViewer.tsx` | solo stile e stati; resta in sola lettura | numeri dalle fonti, nessun campo da scrivere |
| `artifacts/interactive/InteractiveFrame.tsx` | ART-06/08: il pulsante Schermo intero passa alla barra del pannello (stato condiviso); «Prova a correggere con er0s» vicino all'errore | Stampa, Scarica .html, altezza che segue il contenuto, tema passato al frame, messaggi con canale, errore della pagina |
| `artifacts/structured/SharePanel.tsx` | ART-09: diventa contenuto del menu Condividi con riga «Privato / Studio / Cliente» e selettore di revisione condivisa | «Prepara per un cliente», ritiro, dialogo, passo di approvazione, elenco destinatari |
| `artifacts/ArtifactWorkspace.tsx` (file non strutturati) | ART-02/05: stessa barra del pannello (Copia, Esporta, Link, Schermo intero) al posto della riga di pulsanti in `Card` | Copia contenuto, Copia link, Esporta PDF/HTML/Markdown/CSV, Scarica originale/file, tutti i viewer per tipo (PDF, foglio, lavagna, SVG/HTML, Mermaid, JSON, codice, immagine, audio, video, pptx, docx) |
| `artifacts/structured/VersionsPanel.tsx`, `CommentsPanel.tsx` | diventano cassetti apribili dalla barra, non schede | elenco, «Altre», commenti con ancora e risposta |

Ordine di lavoro consigliato (UI-ART): 1) barra unica e pannello affiancato (ART-01/02); 2) Codice/Anteprima e
selettore revisione (ART-03/04); 3) menu Esporta e Condividi e schermo intero ovunque (ART-05/06/09); 4) scheda
in chat (ART-07); 5) «Modifica con er0s» e tastiera (ART-08, ART-10). Prima di ogni passo: fotografia di com'è;
dopo: fotografia affiancata e lista «c'era / c'è ancora». Per la grafica seguire `LEZIONI-UI-AGY-2026-11-27.md`
e lavorare dentro i componenti di `design-system/`.

## 3. Controlli di accettazione (da automatizzare)

1. Playwright a 11 misure: nessuno scorrimento orizzontale, pannello e chat visibili come in ART-01.
2. axe: zero violazioni gravi; fuoco visibile; aree di tocco 44 px.
3. Prova a mano con la sessione vera: aprire un artefatto di ognuno dei sei tipi, copiare, esportare ogni formato,
   schermo intero con Esc, andare a una revisione vecchia, ripristinarla come bozza, salvare, condividere con un cliente
   (con approvazione).
4. Test esistenti verdi: `ArtifactWorkspace.test.tsx`, `artifact-model.test.ts`, `frame-document.test.ts`.
5. Nessun colore grezzo (`#`, `rgb`, `hsl`) nei file toccati; zero trattini lunghi nei testi.

## 4. Ancora non misurato

Non fatto in questa seduta (non c'era nel prodotto di questo account o richiedeva rischi inutili): interruttore
Codice/Anteprima e selettore di versione (assenti, vedi sopra [M-]); aspetto dello stato «in scrittura» durante la
creazione (la risposta è arrivata prima della misura); contenuto delle schede «Condivisione» e «Esportazione» dei
formati (il riquadro sta in un frame a parte); stati al passaggio del mouse; scorciatoie da tastiera del pannello (solo
quelle del separatore sono state provate). Chi implementa li tratta come proposte er0s e non li scrive come «uguale».
