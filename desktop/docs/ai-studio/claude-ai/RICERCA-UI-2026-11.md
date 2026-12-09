# Ricerca UI per la riprogettazione di er0s (27/11/2026)

Scopo: dare a chi progetta la console (agente di design, orchestratore) misure e schemi presi da prodotti e standard di oggi, non da memoria. Non modifica codice. Si legge insieme a [0016](../decisioni/0016-lingua-visiva-aaa.md), [0020](../decisioni/0020-impostazioni-e-spazio-aaa.md), [0021](../decisioni/0021-chat-unica-porta-come-antigravity.md) e a `docs/audit-pagine/`.

**Come leggere le fonti.** Ogni affermazione porta un codice tra parentesi quadre, es. [S3], che rimanda alla bibliografia in fondo. Le fonti sono di tre livelli: **P** primaria (pagina ufficiale, changelog, standard), **S** secondaria (blog, stampa, forum, riassunto di un terzo), **R** solo risultato di ricerca (ho letto soltanto il titolo e l'estratto, non la pagina). Dove non c'è fonte c'è scritto «nessuna fonte, scelta di progetto». Dove la pagina non si è lasciata leggere c'è scritto «non verificato». Le date dei prodotti vengono dai changelog; i blog di terzi a volte discordano e lo segnalo.

**Cosa ho calcolato io.** I rapporti di contrasto dei token di 0016 (tabella al punto 4.3) sono calcolati con la formula WCAG di luminanza relativa [S30]. Le larghezze delle colonne (punto 6) derivano dalle soglie di [S23] e dalla sidebar da 236 px misurata nell'audit.

---

## 1. Sintesi in 12 righe

1. La chat è l'ossatura: sidebar con storico e progetti a sinistra, conversazione al centro, pannello di lavoro a destra (artifact, file, passi). claude.ai, ChatGPT e Antigravity convergono qui [S1][S2][S6][S7][S20].
2. La sidebar è la parte più silenziosa dello schermo: più scura del contenuto, icone piccole, testo inattivo attenuato, meno linee. Linear l'ha rifatta così a marzo 2026 [S10][S11]; Anthropic ha ridisegnato 400 icone con tratto uniforme e sidebar più leggibile [S4, secondaria].
3. Il lavoro degli agenti si mostra come registro di passi (in attesa, in corso, fatto, fallito), schede strumento comprimibili e tre livelli di dettaglio (Dettagliata, Normale, Riassunto) [S3][S42]; le richieste di approvazione si agganciano sopra il campo di scrittura e si raccolgono in una Inbox unica [S7][S8].
4. Antigravity ha un secondo layout «Knowledge Work»: permessi in linguaggio semplice, avanzamento in una riga, «File» chiamati «Cartelle» [S7]. È il modello per gli studi professionali, che non sono sviluppatori.
5. Elenco e dettaglio affiancati solo da 840 dp in su; sotto, un pannello alla volta con «indietro». I dettagli non stanno in modali [S23][S24]. Contano la larghezza del contenitore, non del dispositivo [S23][S35].
6. Su telefono: barra in basso con 3-5 destinazioni [S25], già adottata da Vercel, Superhuman e ChatGPT nel 2026 [S13][S16][S20]; tocchi da 44 px [S2][S27]; campi a 16 px per non far zoomare iOS [S51].
7. Le impostazioni sono un elenco di categorie con dettaglio a lato (su telefono, un elenco da toccare) [S24]; Raycast aggiunge la ricerca dentro le impostazioni [S18]; ChatGPT le tiene in pagina intera, secondo una segnalazione di un utente [S20b].
8. La panoramica non è una griglia di card: Linear riserva il peso visivo a ciò che serve al compito [S10]; Antigravity offre sezioni dinamiche che l'utente fissa o nasconde [S7]; Notion apre su sezioni (prossimi eventi, recenti, preferiti) [S14].
9. Il grafo globale diventa un groviglio man mano che le note crescono; il rimedio è il grafo locale a profondità regolabile, i filtri, le etichette che sfumano e la scelta di cosa disegnare [S46][S47][S48]. Nessuna fonte sul grafo su telefono.
10. Voce: indicatore sempre visibile e segnale sonoro all'ascolto [S53], trascrizione modificabile prima dell'invio [S6], mai approvazione a voce di azioni distruttive, una sola conversazione vocale alla volta [S9]. Una PWA su iOS perde il microfono in background [S41]: la parola di attivazione funziona solo a schermata aperta.
11. Soglie misurabili: contrasto 4,5:1 [S30], bersaglio 44 px AAA e 24 px AA [S26][S27], reflow a 320 px [S31], riga fino a 75-80 caratteri [S45][S28], safe area con `viewport-fit=cover` [S33][S34], tastiera con `interactive-widget=resizes-content` [S33], animazioni ridotte [S36].
12. Rischio nostro: crema più accento caldo è oggi essa stessa una famiglia di «AI slop» [S50]. Il giallo `#F2C230` su bianco fa 1,68:1 (calcolo mio): mai testo né unico segnale su fondo chiaro.

---

## 2. Come sono fatti oggi i prodotti di riferimento

Per ogni prodotto: navigazione, densità e colore, elenchi e dettagli, vuoti, account e impostazioni, telefono. Dove una voce manca, la fonte non la descrive.

### 2.1 claude.ai e app Claude

- **Navigazione.** Dal 7 luglio 2026 chat e Cowork stanno nella stessa casa, con un solo posto per progetti e artifact [S1]. Il 16 settembre le funzioni Cowork sono entrate in ogni conversazione, senza scegliere prima una modalità [S1]. Su desktop esiste una sezione «Customize» che raccoglie skill, plugin e connettori (25 febbraio) [S1].
- **Claude Code su desktop (14 aprile 2026).** Sidebar con tutte le sessioni attive e recenti in un'unica lista, filtri per stato, progetto, ambiente, raggruppamento per progetto, archiviazione automatica a PR chiusa «per tenere la sidebar sul lavoro vivo»; ogni pannello è trascinabile; viste Verbose, Normal, Summary per quanto mostrare delle chiamate strumento [S3].
- **Densità e tipografia.** Token pubblicati per le app MCP dentro Claude: testo 12/14/16/20 px, titoli 12/14/16/20/24/28/36 px, interlinea 1,4 sul testo, 1,25 per 20-24, 1,1 per 28, 1,0 per 36; pesi 400/500/600/700; raggi 4/6/8/10/12 px e pillola; bordo regolare 0,5 px; ombre solo hairline, sm, md, lg [S2]. Le linee guida chiedono tre livelli di scala (titolo, corpo, didascalia) e due pesi [S2]. Font: Anthropic Sans, a runtime [S2]. Nel 2024 il sito usava Styrene e Tiempos [S5, vecchia].
- **Colore.** Fondo `#FFFFFF`, superfici `#F5F4ED` e `#FAF9F5`, testo `#141413`, secondario `#3D3D3A`, terziario `#73726C`; scuro `#30302E`, `#262624`, `#141413`; bordi come inchiostro al 15, 30, 40 per cento; colori di stato (info, pericolo, successo, avviso) in coppie fondo/testo [S2]. Il 31 ottobre 2026 la designer Joelle Weinstein ha descritto: palette attenuata «perché il lavoro dell'utente risalti», rapporti tra pannelli stretti per far risaltare l'Artifact a destra, sidebar con font più leggibile e spaziatura migliore, 400 icone ridisegnate in una settimana con forme semplici e tratto uniforme [S4, secondaria].
- **Elenchi e dettagli.** Il pannello laterale per le app si apre a circa metà della larghezza della chat e si ridimensiona fino a circa 320 px; c'è il passaggio a schermo intero e ritorno alla stessa posizione di scorrimento [S2]. Le bozze di chat o Cowork si aprono accanto alla chat e si modificano evidenziando il testo [S1].
- **Stati vuoti.** Nessuna fonte.
- **Account e impostazioni.** Le impostazioni elencate nei changelog sono Memory (voci per argomento, modificabili, con interruttore per gli argomenti sensibili), Reflect (riepilogo mensile), Time and focus (pause e ore silenziose) [S1]. La struttura completa della pagina Impostazioni non è documentata: non verificato.
- **Telefono.** Il 20 novembre 2026 è partito il rinnovo grafico dell'app, prima iOS, richiede iOS 26; «chat, progetti e piani restano uguali» [S1]. Una testata riferisce una barra in basso con chat, Projects, Code e Artifacts [S5b, non verificato: la pagina non si è lasciata leggere]. Le app mobili mostrano grafici e diagrammi interattivi nella conversazione (25 marzo) [S1]. Le app MCP su mobile: carosello con la card successiva che spunta, tocchi da 44 pt, area sicura, niente scorrimento annidato [S2].

### 2.2 ChatGPT

- **Navigazione.** Il 9 luglio 2026 l'app desktop ha unito Chat, Work e Codex; la sidebar non mostrava storico né progetti; il 17 luglio OpenAI li ha rimessi, ha sincronizzato Chat e Work tra dispositivi e ha chiamato la vecchia app «ChatGPT Classic» dopo le proteste [S20][S21]. Gruber: togliere la chat da un'app che si chiama ChatGPT è come togliere la modifica del testo da TextEdit [S21]. Il menu «Organizza sidebar» ha l'opzione «In un solo elenco» [S22].
- **Evoluzione 2026.** 14 luglio: ricerca dalla sidebar su chat, progetti, immagini, documenti, con filtri. 21 agosto: su Android la sidebar mostra fino a otto chat recenti. 21 ottobre: chat bloccate fuori da storico, fissate e ricerca. 20 novembre: «Space» sostituisce «Library» come casa di pagine, slide, immagini, file [S20].
- **Menu account e impostazioni.** Privacy Center nel menu account (21 settembre), cronologia di sicurezza in Impostazioni (25 settembre), cambio account fino a due (30 ottobre), Impostazioni > Voce [S20]. Un utente segnala che le impostazioni sono ora una pagina intera invece di un popup compatto [S20b, forum, S].
- **Telefono.** Dal 19 novembre nuovo layout con barra di tab in cui si fissano Codex, Projects, Images; interruttore «New ChatGPT design» in Impostazioni [S20].
- **Voce.** Le modalità Standard e Advanced chiudono l'11 dicembre 2026, resta GPT-Live; la voce in corso compare su Lock Screen e Dynamic Island (31 agosto) [S20].
- **Lezione.** Il rinnovo del luglio fu ritirato in parte in otto giorni perché toglieva dalla vista ciò che si usa ogni giorno [S21].

### 2.3 Google Antigravity (2.0)

- **Struttura.** App autonoma con tre zone: sidebar a sinistra, tela della conversazione al centro, pannello laterale a destra; in basso il compositore con allegati, selettore modello e agente, pillola dei permessi per conversazione e pulsanti vocali; le richieste di permesso si agganciano sopra il compositore [S7, secondaria che cita la versione 2.33].
- **Sidebar.** Sezione «Fissati» e sezioni per progetto, ordinabili per ultimo aggiornamento, ultimo prompt o ordine libero; badge di stato Working, Background Command Running, Action Required, Unread [S7]. Raggruppamento per progetto, stato o recenza, nomi dei worktree [S6, 19 maggio 2026, P]. Le conversazioni senza progetto stanno in una sezione a parte [S6].
- **Pannello Overview.** In alto Review (con totali +/-), File o Cartelle, Terminale, Estensioni; sotto sezioni dinamiche (Subagenti, Compiti in background con Annulla, Obiettivi, Documenti, Artifact, Link, File modificati, Caricamenti, Pull request) e un menu «Personalizza sezioni» per fissarle o nasconderle [S7].
- **Pannello laterale a schede.** Un elemento di Overview si apre come scheda; massimizza con Cmd+Shift+M; il «+» apre una nuova scheda con browser; visualizzatori per PDF, notebook, media [S7].
- **Due layout.** «Software Engineering» (git, worktree, terminale, diff in linea) e «Knowledge Work» (niente worktree, avanzamento in una riga di stato, riassunto dei permessi in linguaggio semplice, «Files» diventa «Folders», pannello su Documenti, Artifact, Link, Caricamenti) [S7]. I piani business e enterprise restano su Software Engineering di default [S7].
- **Artifact e piani.** Piano di implementazione modificabile prima del codice (`/plan`), Walkthrough a fine lavoro con riassunto, file, schermate; commenti in stile Google Docs sugli artifact [S7][S8]. Righe «Worked for...» che si comprimono a fine lavoro [S7].
- **Inbox.** Registro unico degli agenti in attesa di una persona: autorizzare un comando distruttivo, approvare un piano, dare un parere [S8, secondaria]. Un thread del forum chiede se l'Inbox sia stata rimossa [S8b, forum]: stato nella versione attuale incerto. Non invia notifiche di sistema per impostazione predefinita [S8].
- **Voce.** Icona del microfono accanto ai campi di testo con trascrizione dal vivo, ripulita e modificabile prima dell'invio (19 maggio) [S6]. Voice Mode (Gemini Live) dal 3 al 9 novembre 2026: avvio da pulsante a campo vuoto; si danno compiti, si guida il lavoro, si risponde ai permessi a voce; azioni distruttive (rm, sudo, force-push) non si approvano a voce, si possono rifiutare; una sola conversazione vocale alla volta; non nei sub-agenti, non nelle sessioni cloud; l'audio va ai server Google, la trascrizione resta sul computer; a fine chiamata la scheda trascrizione mostra un riassunto breve [S9, secondaria che cita il changelog 2.30-2.31].
- **Telefono.** Nessuna fonte (prodotto desktop).

### 2.4 Linear

- **Rinnovo del 12 marzo 2026.** Sidebar «più scura di qualche tacca» perché risalti il contenuto; schede più compatte con angoli arrotondati e alcune solo icona; icone ridisegnate e più piccole; sfondi colorati delle icone dei team tolti; meno divisori, quelli rimasti arrotondati e a contrasto più morbido; grigio di default più caldo e meno saturo («troppo caldo diventa fangoso»); stessa densità di informazione, peso visivo riservato a ciò che serve al compito; intestazioni, navigazione e controlli di vista uguali tra progetti, issue, revisioni, documenti [S10][S11].
- **Tema.** Dal 2024 temi generati in LCH con tre variabili (base, accento, contrasto) invece di 98; Inter Display per i titoli e Inter per il resto; testo e icone neutre più scuri in chiaro e più chiari in scuro [S12].
- **Commenti.** Invio con Enter o con Cmd/Ctrl+Enter a scelta [S11].
- **Telefono, stati vuoti, impostazioni.** Non descritti nelle fonti lette.

### 2.5 Notion

- **Sidebar (aggiornamento 2026).** Schede con icona: Home (prossimi eventi, recenti, preferiti, agenti, teamspace, condivise, private), Chat con Notion AI (agenti per uso recente, cronologia con puntino blu per le risposte non lette), Meeting. Inbox fissa in alto a destra, nome dello spazio e selettore in basso, tutto il resto personalizzabile (numero di elementi per sezione, ordine, nascondi) [S14, P].
- **Ricerca e scorciatoie.** Modale di ricerca con Cmd/Ctrl+K; ridimensiona trascinando il bordo; comprimi con Cmd/Ctrl+\ [S14].
- **Impostazioni.** In fondo alla sidebar insieme a Modelli e Cestino; cestino 30 giorni [S14].
- **Telefono.** La pagina non lo descrive. Una testata segnala un'app iPhone autonoma «Agents» (7 luglio 2026) [S15, R: solo titolo] e una barra a schede [R, non verificato].

### 2.6 Raycast (Mac v2, 14 maggio 2026)

- **AI.** «Quick AI» per una domanda e «AI Chat» per conversazioni: lo stesso compositore alimenta entrambi, quindi si passa dall'una all'altra senza cambiare gesto [S17]. Sidebar della cronologia a gruppi Fissate, Progetti, Recenti, Archiviate; ricerca che cerca nel testo dei messaggi; Cerca nella chat con Cmd+F; ramificazione da ogni messaggio; pillola «Crediti in esaurimento» sopra il compositore; chiamate strumento espandibili [S18].
- **Impostazioni.** La sidebar delle impostazioni ha una ricerca che copre estensioni, comandi e preferenze [S18].
- **Densità.** Modalità compatta; griglie con 3-6 colonne scelte dall'utente: l'obiettivo dichiarato è lasciare decidere la densità [S18]. «Liquid Glass» usato con parsimonia [S17]. Solo desktop.

### 2.7 Arc e Dia

- Dia, changelog 2026 [S19, P]: Focus Mode nasconde sidebar o schede, i controlli compaiono al passaggio (22 ottobre); anteprima al passaggio sui gruppi compressi; scheda attiva fuori vista tiene la favicon nella sidebar.
- Chat nella sidebar: la bolla di caricamento si trasforma in voci di chiamata strumento mentre lavora (5 novembre); si possono accodare, riordinare, modificare e guidare messaggi senza interrompere gli strumenti (29 ottobre); pausa e ripresa della risposta (24 settembre); colonne di chat più larghe, testo più grande, compositore più compatto nelle finestre larghe (12 novembre); la dettatura continua cambiando scheda e mostra un indicatore in corso, si può scrivere nella barra comandi mentre si detta (24 settembre, 1 ottobre).
- Telefono: nessuna fonte.

### 2.8 Vercel dashboard (default per tutti dal 26 febbraio 2026)

Schede orizzontali spostate in una sidebar ridimensionabile e nascondibile; navigazione uguale a livello team e progetto; i flussi più comuni in cima; «Progetti come filtri» per passare in un clic dalla versione team a quella progetto della stessa pagina; barra flottante in basso per l'uso a una mano su telefono [S13, P].

### 2.9 Superhuman Mail (rinnovo mobile, 1 settembre 2026)

Barra in basso persistente con Inbox, Calendario, Ricerca (prima il calendario era un'icona piccola in alto a sinistra e la ricerca richiedeva un gesto nascosto); Recenti e Ask AI vicini; scrittura e risposta unificate; Ricordami, Invia dopo, Snippet a un tocco; scrivi con AI e con la voce; i commenti del team sembrano diversi dalle email; Liquid Glass su iOS e Material 3 su Android; font più grandi, contrasto più alto, colori più caldi; motivi dichiarati: meno azioni nascoste, aree chiave a un tocco [S16, P]. Sulla densità la pagina non dice nulla. Il palette di comandi (Cmd+K) che mostra le scorciatoie accanto a ogni comando è descritto da un'analisi di terzi [S16b, R].

### 2.10 Che cosa hanno in comune (con il peso delle fonti)

| Tratto | Dove | Livello |
|---|---|---|
| Sidebar attenuata, contenuto in primo piano | Linear, Claude | P, S |
| Storico, progetti e fissati nella sidebar, raggruppabili e filtrabili | Claude Code, ChatGPT, Antigravity, Raycast, Notion | P |
| Stesso compositore per domanda veloce e conversazione lunga | Raycast, Antigravity | P |
| Lavoro in corso come righe che si comprimono, con viste a più dettaglio | Claude Code, Antigravity, Dia | P |
| Barra in basso 3-5 voci su telefono nel 2026 | Vercel, Superhuman, ChatGPT, Claude (non verificato) | P |
| Sezioni della panoramica personalizzabili | Antigravity, Notion | P, S |
| Ricerca nel testo dei contenuti | ChatGPT, Raycast, Notion | P |
| Rinnovi ritirati per aver nascosto l'uso quotidiano | ChatGPT | S |

---

## 3. Pattern concreti

### 3.1 Elenco e dettaglio affiancati, responsive

- Due pannelli affiancati quando c'è spazio, un solo pannello alla volta altrimenti; il dettaglio a schermo intero con «indietro» sul piccolo [S24].
- Soglie di larghezza della finestra: compatta sotto 600, media da 600 a 839, estesa da 840 a 1199, grande da 1200 a 1599, extra grande da 1600; vale la finestra, non il dispositivo [S23]. Fino a tre pannelli (elenco, dettaglio, extra) [S24].
- Comportamento del «indietro»: nel pannello singolo torna all'elenco saltando i cambi di contenuto; in due pannelli cambiare elemento non crea un passo indietro (opzione `PopUntilScaffoldValueChange`, consigliata nella maggior parte dei casi) [S24].
- Un dettaglio non selezionato mostra un segnaposto; non è nelle fonti: nessuna fonte, scelta di progetto.
- Per er0s la soglia deve valere sul contenitore, non sulla finestra, perché la sidebar occupa 236 px: `container-type: inline-size` e `@container (width >= 840px)` [S35]. Le app dentro Claude fanno lo stesso: nessun breakpoint fisso, container query da 320 px in su [S2].
- Pannello laterale in stile Claude: si apre a circa metà dell'area, ridimensionabile fino a circa 320 px, con pulsante per schermo intero [S2]. Antigravity: schede nel pannello, massimizza con una scorciatoia, riapri la scheda chiusa [S7].
- Il dettaglio non è una modale: l'audit conta undici modali nella console attuale e due passi per la scheda completa (G10); la fonte per il pattern è [S24] (il suo esempio canonico è proprio un client di posta).

### 3.2 Impostazioni

- Struttura: categorie a sinistra, impostazioni della categoria a destra; la guida Android lo cita come uso minore del list-detail («dividere le preferenze in categorie») [S24]. Su telefono: elenco di categorie, poi pagina della categoria.
- Ricerca dentro le impostazioni: Raycast la mette in cima alla sidebar delle impostazioni [S18].
- Nuove sezioni dei prodotti 2026: Memoria, Riflessione, Tempo e concentrazione (Claude) [S1]; Privacy Center, sicurezza e accesso, cambio account (ChatGPT) [S20]; Interface Layout in Settings > General (Antigravity) [S7].
- Collegamenti con logo: Claude chiede icone monocromatiche a contorno per l'interfaccia, e per un'app MCP un'icona PNG o JPEG da 64 a 128 px sotto 10 KB [S2]. Il logo dei servizi esterni accanto al nome: nessuna fonte oltre a 0020, scelta di progetto.
- Riga di impostazione (etichetta a sinistra, controllo a destra, nota sotto) e altezza della riga: nessuna fonte, scelta di progetto. Il controllo deve avere almeno 24 px [S26], meglio 44 [S27].
- Interruttore solo per effetto immediato, menu «...» per azioni secondarie, un solo pulsante principale: 0020 e AGENTS.md; nessuna fonte esterna.

### 3.3 Panoramica che non sia un muro di card

- Peso visivo solo a ciò che serve al compito, stessa densità [S10].
- Sezioni dinamiche che compaiono solo se hanno contenuto, con menu per fissare o nascondere [S7]; sezioni a elenco (prossimi eventi, recenti, preferiti) [S14].
- Tenere la vista sul lavoro vivo: Claude Code archivia da solo le sessioni chiuse [S3].
- Una pillola in barra con il numero di compiti in corso, che diventa ambra con un punto interrogativo quando uno attende una persona [S42].
- Panoramica poi dettaglio su richiesta (mantra di Shneiderman) [R, riassunto di terzi: https://uxcel.com/lessons/dashboard-best-practices-876]; quando ogni riquadro ha lo stesso peso, nulla risalta [R].
- Dall'audit: riquadri KPI a zero sono decorazione (G8); il vuoto insegna e porta un pulsante: tre indicazioni NN/g su stato del sistema, indizi per imparare, scorciatoia verso il compito [S44].
- Nessuna fonte per il numero di sezioni: scelta di progetto.

### 3.4 Knowledge graph e note collegate

- Il grafo con tutto è «bello da vedere ma un caos inutile» con molte note; il rimedio d'uso è il grafo locale che mostra le note collegate alla nota attiva con profondità regolabile [S48, S]; la guida di Obsidian elenca filtri (ricerca, tag, orfani, solo file esistenti), gruppi a colori, profondità del grafo locale, soglia di dissolvenza delle etichette, dimensione dei nodi, spessore dei link, forze [S47, P].
- Il locale è nascosto in Obsidian: «non c'è un pulsante nella barra e non ha scorciatoia» [S48]. In er0s il locale è nella pagina della nota, già pronto.
- Cambridge Intelligence: partire dal compito dell'utente; ridurre i tipi di nodo (gli altri diventano metadati); derivare i collegamenti; dimensionare i nodi con una misura (centralità); filtrare e aggregare [S46, P]. Aprire a partire da un nodo e chiedere i vicini; limitare i tipi che si possono espandere [R: https://cambridge-intelligence.com/dealing-with-starbursts/].
- Reti «ego»: nodo focale più vicini a k passi; in panoramica i gruppi come simboli aggregati, il sottografo al clic [R: https://diglib.eg.org/bitstream/handle/10.1111/cgf15078/v43i3_03_cgf15078.pdf].
- Su telefono: nessuna fonte specifica. Reflow ammette uno scorrimento in due direzioni per diagrammi che lo richiedono [S31]; resta valido dare un'alternativa testuale (elenco dei collegamenti). Il resto è scelta di progetto (punto 6, Brain).

### 3.5 Assistente vocale sempre disponibile

- **Stati da mostrare**: a riposo, in ascolto della parola, in registrazione, in elaborazione, parlante, in pausa, errore, spento; una macchina a stati esplicita [R: https://powerapp.pro/ship-voice-features-that-users-trust-implementing-privacy-fi].
- **Segnali**: all'ingresso in ascolto un suono e un segno visivo; a fine parlato un suono e il passaggio a «sta pensando» [S53, R, specifico di Alexa Auto].
- **Privacy**: distinguere «ascolto la parola» da «registro»; parola di attivazione sul dispositivo [R: powerapp.pro]; il sistema operativo mostra già un punto arancione (microfono) o verde su iOS e un punto verde su Android 12 e successivi [S56, S/R]. L'indicatore dell'app si aggiunge, non lo sostituisce.
- **Trascrizione**: modificabile prima dell'invio [S6]; la dettatura sopravvive al cambio di pagina con indicatore in corso [S19]; a fine chiamata una scheda con riassunto [S9]; sulla voce in corso la schermata di blocco di iOS mostra lo stato (ChatGPT) [S20].
- **Limiti di sicurezza**: nessuna approvazione vocale di azioni distruttive, solo rifiuto [S9]. Una sola conversazione vocale alla volta [S9].
- **Dove vive il pulsante**: icona del microfono accanto al campo di testo [S6]; «Scrivi con la voce» in Superhuman [S16]. Il widget flottante: nessuna fonte, scelta di progetto.
- **Parola di attivazione nel browser**: esiste un motore in WebAssembly con Web Worker, richiede contesto sicuro (HTTPS) e una chiave di accesso del fornitore [S52, P del fornitore]. Sarebbe una dipendenza nuova e un costo: serve il via libera del titolare (regola «nessuna dipendenza nuova»). Su openWakeWord non ho trovato nulla.
- **Limite tecnico**: su iOS un'app installata perde il microfono in background o con lo schermo bloccato; la traccia passa a `ended` dopo circa 30 secondi e va richiesta di nuovo [S41, segnalazioni utenti, non ufficiale]. Quindi: telefono con pulsante «parla» e, se ci si tiene, parola di attivazione solo a schermata aperta e accesa; desktop con la scheda in primo piano. Da provare sulla versione iOS di destinazione (ci sono anche regressioni iOS 26 su `visualViewport` e `dvh` [S40]).

### 3.6 Chat con agenti: lavoro in corso e approvazioni in linea

- **Registro dei passi**: elenco verticale con glifi in attesa, in corso, fatto, fallito; i passi falliti restano visibili, il passo in corso resta in vista [S42].
- **Schede strumento**: una per azione con nome, input, output, durata, stato; chiamate identiche consecutive si fondono in una con il conteggio [S42]. Raycast le rende espandibili [S18]; Dia trasforma la bolla di caricamento in queste voci mentre lavora [S19].
- **Ragionamento**: sezione «Pensa» chiusa di default con una riga di riassunto [S42].
- **Tre livelli di dettaglio**: Verbose, Normal, Summary [S3]. Antigravity comprime le azioni in «Worked for...» a fine lavoro [S7] e, nel layout Knowledge Work, in una sola riga di stato [S7].
- **Piano**: elenco numerato modificabile prima di partire, con un solo pulsante «Esegui», per compiti oltre tre passi [S42]; Antigravity ha un artifact «piano» editabile e commenti in stile documento [S7].
- **Costo e anteprima**: stima in minuti o crediti accanto a «Esegui» quando il costo varia oltre 3 volte [S42].
- **Interruzione**: pausa che blocca il registro, accetta una correzione e mostra la differenza del piano prima di riprendere, per compiti oltre 30 secondi [S42]; Dia permette di accodare, riordinare, modificare e guidare i messaggi senza fermare gli strumenti [S19].
- **Pillola «in corso»**: conteggio in barra, ambra con punto interrogativo se un compito chiede input; per compiti oltre un minuto o più di uno insieme [S42].
- **Approvazioni a livelli**: lettura senza richiesta (grigio), scrittura una volta per sessione e ambito (blu), distruttiva ogni volta e mai «consenti sempre» (rosso) [S42]. Approvazione in blocco: una lista di azioni dello stesso livello, tutte spuntate, un pulsante; le distruttive sempre da sole; solo se più di tre scatterebbero in un minuto [S42].
- **Dove compare la richiesta**: agganciata sopra il compositore [S7] e raccolta in una Inbox unica per tutti gli agenti [S8].
- **Che cosa mostrare**: l'effetto concreto, non la chiamata grezza; vietato chiedere dopo l'effetto [R: https://www.setproduct.com/blog/ai-agent-ui-design-patterns e sintesi di terzi sulle approvazioni].
- **Risultato**: elenco dei file cambiati con righe, per rischio, poi la prosa; sezioni «Verificato», «Assunto», «Non riuscito» [S42]. Registro delle azioni con annulla per azione, anche a sessione chiusa; «Prendi in mano» che passa piano e passi a una persona [S42].
- **Componenti pronti**: la libreria AI Elements di Vercel ha Plan, Task, Queue, Confirmation [S43, R]: va confrontata col design system esistente; adottarla è una dipendenza nuova (serve il via libera del titolare).
- Il fatto che le approvazioni siano «da una persona diversa da chi propone» e legate al contenuto è una regola di er0s (0021, AGENTS.md), non delle fonti.

---

## 4. Regole misurabili

### 4.1 Tabella

| Voce | Regola | Fonte |
|---|---|---|
| Scala tipo, testo | 12, 14, 16, 20 px; interlinea 1,4 (1,25 a 20) | [S2] |
| Scala tipo, titoli | 12, 14, 16, 20, 24, 28, 36 px; interlinea 1,4 fino a 16, 1,25 a 20-24, 1,1 a 28, 1,0 a 36 | [S2] |
| Livelli e pesi | tre livelli (titolo, corpo, didascalia), due pesi (normale, enfatico) | [S2] |
| Pesi disponibili | 400, 500, 600, 700 | [S2] |
| Campo di testo su iOS | almeno 16 px, altrimenti Safari ingrandisce al focus; non usare `maximum-scale=1` perché blocca lo zoom | [S51, S] |
| Larghezza di lettura | 50-75 caratteri come riferimento; fino a 80 per AAA | [S45][S28] |
| Interlinea e spazio paragrafi | AAA: interlinea 1,5; spazio tra paragrafi 1,5 volte l'interlinea. Il contenuto non deve rompersi se l'utente impone 1,5, paragrafi 2, lettere 0,12, parole 0,16 (em) | [S28][S29] |
| Contrasto testo | 4,5:1; grande (18 pt, o 14 pt grassetto, circa 24 e 18,5 px) 3:1; non si arrotonda | [S30] |
| Contrasto non testuale | 3:1 per componenti e grafici | [S30, solo didascalia] |
| Bersaglio, minimo | 24x24 px CSS, con eccezioni (spazio, in riga, equivalente, controllo del browser) | [S26] |
| Bersaglio, rafforzato | 44x44 px CSS | [S27] |
| Bersaglio su telefono | almeno 44x44 pt, spazio tra elementi, azione primaria nella parte bassa | [S2] |
| Riflusso | contenuto a 320 px di larghezza senza scorrimento in due direzioni; eccezioni per mappe, diagrammi, tabelle di dati, barre strumenti | [S31] |
| Focus non coperto | un elemento con focus non deve essere interamente nascosto da barre fisse; `scroll-padding` | [S32] |
| Breakpoint | compatta < 600, media 600-839, estesa 840-1199, grande 1200-1599, extra grande >= 1600; altezza: compatta < 480 | [S23] |
| Barra di navigazione | 3-5 destinazioni di pari importanza, finestre compatte | [S25] |
| Pannelli | un pannello sotto 840; due da 840; tre ai più larghi | [S23][S24] |
| Pannello laterale | circa metà dell'area, minimo circa 320 px | [S2] |
| Container query | `container-type: inline-size`; `@container (width > 700px)`; unità `cqi` | [S35] |
| Animazioni | `prefers-reduced-motion: reduce`: sostituire con dissolvenza, non togliere il feedback; supportato da gennaio 2020 | [S36] |
| Safe area | `viewport-fit=cover` e `env(safe-area-inset-*)`, anche come `padding` e `scroll-padding` | [S33][S34][S2] |
| Tastiera | `interactive-widget=resizes-content` fa adattare il layout; predefinito `resizes-visual` | [S33] |
| Installazione | manifest con `name` o `short_name`, icone 192 e 512 px, `start_url`, `display` standalone; HTTPS; Chrome richiede un clic e 30 secondi | [S38][S39] |
| iOS 26 | ogni sito aggiunto alla Home si apre come app web per impostazione predefinita | [S37] |
| Push su iOS | da iOS 16.4, solo per app installate alla Home | [S39] |
| Raggi | 4, 6, 8, 10, 12, pillola; bordo 0,5 px | [S2] |
| Ombre | hairline, sm, md, lg (token Claude); solo su elementi sollevati | [S2][S49] |
| Durate e curve dell'animazione | nessuna fonte, scelta di progetto (suggerito 120-200 ms per feedback, 200-300 ms per pannelli) | nessuna |

### 4.2 Verifica dei token di 0016 contro le fonti

- La scala 13/15/17/22/28 di 0016 non coincide con quella di Claude (12/14/16/20/24/28). Non è un errore: la fonte è un riferimento, non uno standard. Il campo deve restare a 16 px su telefono [S51], quindi il corpo a 15 px e il campo a 16 px sono incoerenti solo se il campo è lo stesso componente dappertutto: servono due dimensioni, o corpo a 16.
- Raggi 8/12/999 di 0016 sono un sottoinsieme dei raggi Claude [S2]. Bordo 1 px contro 0,5 px: scelta di progetto.
- Titolo di pagina a 28 px con interlinea 1,15 e tracking -0,02 em: l'interlinea è vicina a 1,1 di Claude per 28 px [S2]; il tracking non ha fonte, scelta di progetto.
- Un solo pulsante principale per pagina in alto a destra: nessuna fonte, scelta di progetto. Raycast e Linear mostrano che il comando di creazione sta nell'intestazione [S11][S18] ma non lo dicono come regola.

### 4.3 Contrasti calcolati sui token di 0016 (formula WCAG [S30])

| Coppia | Rapporto | Esito |
|---|---|---|
| Testo `#1C1C1A` su pagina `#FFFFFF` | 17,07 | passa |
| Testo secondario `#6E6D68` su `#FFFFFF` | 5,18 | passa (4,5) |
| Testo secondario `#6E6D68` su sidebar `#F7F6F2` | 4,79 | passa, margine stretto |
| Testo `#EDECE8` su pagina scura `#191917` | 14,89 | passa |
| Testo secondario `#9C9A93` su `#191917` | 6,25 | passa |
| Testo secondario `#9C9A93` su `#21211E` | 5,73 | passa |
| Accento `#F2C230` su `#FFFFFF` | **1,68** | **non passa 3:1** |
| Accento `#F2C230` su `#F7F6F2` | **1,55** | **non passa 3:1** |
| Accento `#F2C230` su `#191917` | 10,51 | passa |
| Inchiostro `#1C1C1A` su accento `#F2C230` (pillola con numero) | 10,19 | passa |
| Bordo `#E9E7E1` su `#FFFFFF` | 1,24 | ok per separatori, non per il bordo di un campo |
| Bordo scuro `#2E2D2A` su `#191917` | 1,28 | idem |

Conseguenze: l'accento giallo è ammesso come riempimento con testo scuro sopra e come indicatore insieme ad altro segno (forma, testo, posizione), mai come unico indicatore di stato su fondo chiaro. Un campo di modulo ha bisogno di un bordo almeno 3:1 con lo sfondo, oppure di un fondo distinto, perché 1,24:1 non lo rende individuabile [S30, 1.4.11 citato solo in didascalia]. I token di Claude usano bordi al 15-40 per cento di inchiostro [S2]: nello stesso ordine di grandezza dei nostri per i separatori.

---

## 5. Errori da evitare

### 5.1 «AI slop»

Fonti: guide di pratica, non ricerca controllata. Concordano sull'elenco [S49][S50].

- Gradiente viola-blu su fondi o testi; testo con gradiente; sfere sfocate fluttuanti [S49].
- Inter o un sans generico ovunque, senza scelta di carattere in token [S49].
- Tre card uguali in fila; ogni cosa in una card annidata [S49][S50].
- Emoji come icone: usare un solo set (Lucide a 20 px nell'esempio) [S49].
- Ombre su ogni elemento; pillole giganti per tutti i pulsanti [S49].
- Testo centrato e largo; il suggerimento è limitare i blocchi di testo a circa 480 px (valore di una sola fonte) [S49].
- Illustrazioni generiche al posto di schermate vere [S49].
- Colori e spaziature arbitrari: bloccare i token e vietare colori nuovi [S49].
- **Avvertenza che riguarda er0s.** Vietare il viola sposta l'IA su un altro default: crema con terracotta, cromo monocromo. Un repository di controllo li elenca come famiglia a sé [S50: https://github.com/funboy322/avoid-ai-design]. La nostra base crema `#F7F6F2` con un accento caldo è vicina a quella famiglia, e a claude.ai [S2]. Non è una ragione per cambiarla (0016 è deciso), è una ragione per non fidarsi della palette per distinguersi: la differenza deve venire dai contenuti veri (note, clienti, scadenze), dal marchio, dall'avatar e dalla precisione delle misure.
- Dalle fonti: «togli finché regge», cioè eliminare ciò che non serve finché la pagina sta in piedi [R: https://dev.to/rams901/hallmark-stop-ai-generated-ui-slop-in-one-command-in-2026-3p9n].

### 5.2 Pannello di amministrazione datato (dall'audit interno, con la fonte esterna dove c'è)

- Titolo che salta tra pagine, intestazione che cambia altezza (G1, G2): fonte esterna su intestazioni uguali tra tutte le viste [S11].
- Quattro stili di «scegli una vista» (G4); tre stili di campo (G9): un solo componente. Fonte esterna: Linear unifica i controlli di vista [S11].
- Descrizione di pagina solo in un tooltip, gergo interno (G3, G6): nessuna fonte esterna; Antigravity ha scelto linguaggio semplice per il lavoro non tecnico [S7].
- Stati vuoti «Nessun X / 0 X» (G7): [S44].
- Riquadri a zero (G8): [S10] (peso visivo a ciò che conta).
- Tutto il dettaglio in modale (G10): [S24].
- Tendine native a tutta larghezza e un campo per ogni filtro (0016): filtri come pillole o menu compatti; le linee guida per le app dentro Claude preferiscono controlli visibili (segmented, chip) ai menu nelle superfici piccole [S2].
- Nascondere nella sidebar ciò che si usa ogni giorno, come ha fatto ChatGPT con lo storico e i progetti nel luglio 2026 [S20][S21].
- Impostazioni impilate in una sola pagina lunga (audit 28-access): list-detail [S24].

---

## 6. Specifiche per tipo di pagina

Convenzioni: `W` è la larghezza del contenitore del contenuto, non della finestra [S23][S35]. Sidebar 236 px (misurata nell'audit) o rail a icone 56 px (scelta di progetto, 0016 dice «icone» su tablet). Con sidebar a 236 px: finestra 1280 dà `W` = 1044 (estesa), finestra 1440 dà `W` = 1204 (grande), finestra 1024 con rail a 56 dà `W` = 968 (estesa), finestra 768 con rail dà `W` = 712 (media). Questi numeri sono miei, derivati da [S23].

Pannelli: elenco 320-400 px, dettaglio minimo 480 px (nessuna fonte per i valori, scelta di progetto; l'ordine di grandezza segue il pannello di Claude da circa 320 px a metà area [S2]).

### 6.1 Guscio: sidebar, ricerca, menu account

- **Struttura.** Sidebar con 12 voci in 4 gruppi come nell'audit (§0.2): conferma da [S1][S3][S20][S14] (storico e progetti nella sidebar), [S10] (sidebar attenuata). Marchio e nome dell'organizzazione in alto; ricerca come icona con Cmd/Ctrl+K [S14]; Impostazioni e account in basso [S14].
- **Componenti.** Voce: icona 16 px, testo 14 px, peso uguale attiva e inattiva (la larghezza non deve cambiare), stato attivo con un solo segnale (sfondo) [audit 0.1, [S10] per attenuare gli inattivi]. Conteggio approvazioni come pillola 20 px con inchiostro su accento (10,19:1, tabella 4.3). Riga 32 px con puntatore fine, 44 px con `pointer: coarse` (24 px minimo [S26], 44 px AAA [S27]).
- **Ricerca.** Modale che cerca nel testo dei contenuti: chat, clienti, note, documenti, con filtri [S20][S18][S14].
- **Menu account.** Tema, installa app, cambio account, privacy e sicurezza, esci [S20 per le voci Privacy e Sicurezza, scelta di progetto per l'ordine].
- **390.** Barra in basso fissa con Chat, Posta, Calendario, Clienti, Altro [S25: 3-5 destinazioni; S16, S13, S20: barra in basso]. Nessuna fonte per la scelta delle quattro: scelta di progetto. «Altro» e il profilo aprono il cassetto con l'elenco completo (0016 prevede il cassetto). Approvazioni: pillola numerica su Chat e su Altro. Altezza barra 56 px più `env(safe-area-inset-bottom)` [S34]; barra flottante come Vercel [S13] solo se non copre il contenuto: `scroll-padding-bottom` [S32].
- **768.** Rail a icone 56 px con etichette al passaggio e al tocco prolungato. Niente barra in basso a questa larghezza: una sola navigazione per fascia (scelta di progetto). Android prevede per le finestre medie una barra con voci orizzontali [S25], alternativa possibile.
- **1440.** Sidebar piena 236 px, ridimensionabile e comprimibile con Cmd/Ctrl+\ [S13][S14].

### 6.2 Chat (la porta, 0021)

- **Struttura.** Sidebar (storico, fissati, progetti), colonna della conversazione, pannello di lavoro a destra (artifact, file, passi). Conferme: [S1][S2][S7]. Compositore in basso con allegati, selettore motore e agente, pillola dei permessi, voce [S7]; stesso compositore per la domanda veloce e la conversazione lunga [S17].
- **Componenti.** Registro dei passi, schede strumento, piano modificabile, scheda di approvazione in linea, riepilogo a fine lavoro (3.6). Vista Dettagliata, Normale, Riassunto, con «Riassunto» di default per i clienti non tecnici [S3][S7]. Ricerca nella cronologia sul testo dei messaggi [S18][S20] (l'audit rileva che oggi manca, problema 2).
- **Misure.** Testo del messaggio con `max-width` di circa 70 ch (stima mia: a 16 px un carattere medio è circa 0,5 em, quindi 70 ch sono circa 560 px; da misurare con il font vero) [S45][S28]. Il compositore e le schede possono essere più larghi del testo ma sullo stesso asse verticale (audit 01 problema 5). Campo a 16 px [S51]. Dia allarga le colonne e ingrandisce il testo nelle finestre grandi [S19].
- **Invio.** Enter o Cmd/Ctrl+Enter a scelta [S11]. Messaggi accodabili e modificabili mentre lavora [S19]. Pulsante invio disabilitato in grigio neutro (audit 01, problema 6).
- **Stato vuoto.** Saluto unico come `h1`, riepilogo di oggi (approvazioni, eventi) come chip nell'intestazione anche a chat avviata (audit 01, problema 3); il vuoto insegna e porta un'azione [S44].
- **390.** Una colonna; compositore fisso sopra la barra in basso con `interactive-widget=resizes-content` [S33] e padding `env(safe-area-inset-bottom)` [S34]; il pannello di lavoro diventa un foglio a tutto schermo con «chiudi» e ritorno alla stessa posizione di scorrimento [S2]; approvazione agganciata sopra il compositore [S7]; microfono accanto al campo [S6].
- **768.** Colonna della conversazione più pannello a scomparsa che copre la colonna (finestra media: un pannello alla volta [S24]).
- **1440.** Tre zone: sidebar 236, conversazione, pannello di lavoro che si apre a circa metà dell'area e si ridimensiona fino a circa 320 [S2]. Pannelli trascinabili come in Claude Code [S3]: nessuna fonte che serva a un cliente non tecnico, valutare.

### 6.3 Oggi (panoramica)

- **Struttura.** Una colonna di sezioni, nessun riquadro KPI iniziale; le sezioni compaiono solo se hanno contenuto [S7][S10]. Sezioni: «Da fare tu» (approvazioni, posta da rispondere, scadenze), «Agenti al lavoro» (registro con pillola) [S42], «In agenda oggi». I numeri compaiono dentro una frase («3 scadenze questa settimana») e non come riquadri, finché non cambiano una decisione (audit G8).
- **Componenti.** Righe dense senza bordo, con azione unica a destra; la card solo per un oggetto che si apre (0016). Menu «Personalizza sezioni» per fissare e nascondere [S7].
- **Misure.** Larghezza di lettura 720 px (scelta di progetto); più colonne solo se la zona di lavoro ne ha bisogno (0020: sopra 1200 px affiancare).
- **390.** Una colonna, le righe a tutta larghezza con tocco da 44 px [S27]. **768.** Come 390 con margini più larghi. **1440.** Due colonne: briefing a sinistra, agenda a destra (nessuna fonte, scelta di progetto).
- **Vuoto.** «Niente da fare oggi» con un solo pulsante: «Chiedi a er0s» (porta unica, 0021) [S44].

### 6.4 Approvazioni

- **Struttura.** In chat la scheda in linea (0021 punto 5); una pagina «Approvazioni» come Inbox unica di tutti gli agenti, ordinata per rischio [S8][S42].
- **Componenti.** Scheda: azione in una frase, effetto concreto (a chi scrive, quanto costa, cosa cambia) e non il payload; livello di rischio con icona e testo oltre al colore [S42 per il contenuto; l'icona accanto al colore non ha fonte letta]; «Approva» e «Rifiuta»; chi propone non approva (regola di er0s). Approvazione in blocco solo per lo stesso livello e mai per le distruttive [S42]. Soldi, firme, legale, dati, pubblicazioni e distruzioni non si approvano a voce [S9].
- **Misure.** Pulsanti da 44 px, spaziati; nessuna approvazione con il solo gesto di scorrimento (nessuna fonte, scelta di progetto: i gesti di Superhuman sono per la posta [S16]).
- **390.** Scheda a tutta larghezza agganciata sopra il compositore; pagina Inbox a elenco con dettaglio in pagina. **768.** Elenco più dettaglio solo da `W` >= 840 [S24]. **1440.** Elenco 360 più dettaglio.
- **Vuoto.** «Niente da approvare» con la riga che spiega cosa arriva qui [S44].

### 6.5 Brain (note e grafo)

- **Struttura.** Due viste: Note (elenco e lettura, predefinita) e Mappa (audit 25-brain). Un solo asse di filtro (tipo). Elenco con scorrimento proprio, nota che scorre da sola (audit).
- **Componenti.** Pagina della nota con «Collegate» come elenco e piccolo grafo locale a profondità 1 e cursore fino a 2-3 [S47][S48]. Mappa globale solo su `W` >= 1200 e sempre filtrata per tipo [S46][S47]. Etichette che sfumano fuori dallo zoom, dimensione del nodo che esprime importanza o affidabilità [S47][S46]. Provenienza in una riga («Aggiornata 27/11, fiducia 75%, da documento») con i dettagli chiusi (audit). Elenco testuale equivalente di ogni vista grafica (scelta di progetto, in linea con la nota su 1.4.10 [S31]).
- **Misure.** Larghezza della nota 65-75 ch [S45][S28]; tetto di nodi per vista, per esempio 40: nessuna fonte, scelta di progetto. Area di tocco del nodo almeno 24 px [S26], 44 px dove c'è spazio [S27]; se i nodi si sovrappongono, toccare seleziona il più vicino e zooma.
- **390.** Solo Note; «Mappa» come schermata a parte con grafo locale, foglio in basso con l'anteprima della nota selezionata (nessuna fonte, scelta di progetto), alternativa testuale. **768.** Note con elenco a scomparsa; Mappa locale. **1440.** Elenco 320 più nota più (da 1200) mappa locale in un terzo pannello [S24 ammette tre pannelli].
- **Vuoto.** «Il Brain è vuoto» più «Chiedi a er0s di importare» o «Nuova nota» [S44].

### 6.6 Clienti, fascicoli e documenti

- **Struttura.** Elenco dei clienti con filtro Clienti / Potenziali e dettaglio a lato (list-detail [S24]); nel dettaglio schede Panoramica, Fascicoli, Documenti, Posta, Calendario, Fatture; i fascicoli solo per gli studi (audit §0.4).
- **Componenti.** Riga: nome, stato, prossima scadenza, un'azione. Documenti: elenco con anteprima nel pannello laterale [S2][S7]. Artifact aperti in un pannello a schede, ingrandibili [S7]; gli artifact sono installabili come app su Mac e Windows dal 24 novembre 2026 in claude.ai [S1]: nessuna fonte che serva a er0s.
- **Misure.** Elenco 320-400 px, dettaglio minimo 480 (scelta di progetto). Ricerca in testa che cerca nel contenuto [S18][S20].
- **390.** Elenco, poi dettaglio a tutto schermo con «indietro» [S24]; le schede del dettaglio come pillole che scorrono. **768.** Come 390. **1440.** Elenco più dettaglio; sopra 1200 con il pannello documenti come terzo [S24].
- **Vuoto.** «Nessun cliente ancora» con «Importa» o «Aggiungi» [S44].

### 6.7 Posta (e WhatsApp, PEC come filtro canale)

- **Struttura.** Elenco, lettura, composizione. Esempio canonico del list-detail [S24]. Barra in basso con Posta, Calendario, Ricerca [S16].
- **Componenti.** Compose e risposta unificati; promemoria, invio differito, snippet a un tocco; scrivi con AI e con la voce [S16]. «Ask AI» vicino a Recenti [S16]. Le proposte di er0s sono bozze con approvazione in linea (3.6). Commenti interni diversi dalle email [S16].
- **Misure.** Come Clienti. Gesti (scorrimento) solo come scorciatoia di un'azione che ha anche un pulsante.
- **390.** Elenco, poi lettura a tutto schermo; compositore a tutto schermo sopra la tastiera [S33][S34]. **768.** Elenco più lettura solo da `W` >= 840. **1440.** Tre colonne con sidebar: elenco 360, lettura, e a destra il contesto del cliente (pannello extra [S24]).
- **Vuoto.** «Collega una casella» con un pulsante (audit G5: niente pulsanti doppi) [S44].

### 6.8 Calendario

- **Struttura.** Giorno, settimana, mese. Nessuna fonte sulla griglia: l'unico dato è che Superhuman porta il calendario in barra in basso per averlo a un tocco [S16]. Il resto è scelta di progetto.
- **Componenti.** Riga «Oggi» con prossimi eventi; evento che si apre in pannello e non in modale (audit G10) [S24]; creare un evento dalla chat.
- **390.** Vista giorno e elenco; **768.** settimana; **1440.** settimana con pannello evento a destra. Tutto scelta di progetto.
- **Vuoto.** «Nessun evento oggi» con «Aggiungi» [S44].

### 6.9 Marketing

- **Struttura.** Apre sulla bacheca dei contenuti (0016).
- **Componenti.** Colonne Idee, Bozze, Da approvare, Programmati, Pubblicati; la card è un oggetto che si sposta (0016). Clic apre il pannello di modifica a destra [S2][S7].
- **Misure.** Su telefono la bacheca scorre dentro il suo riquadro con aggancio, la colonna seguente spunta [S2: «lascia spuntare la card successiva per segnalare lo scorrimento»; `scroll-padding` per le aree sicure]. Sul riquadro la pagina non scorre in orizzontale (0016, [S31]).
- **390.** Una colonna visibile con la successiva che spunta, un selettore a pillole sopra. **768.** Due colonne. **1440.** Tutte e cinque, con `W` >= 1200 [S23].
- **Vuoto.** Dentro la colonna: una frase e il pulsante che la riempie (0016) [S44].

### 6.10 Finanze

- **Struttura.** Entrate, offerte, abbonamenti, piani, contratti come filtro dello stesso elenco (audit PARTE-2).
- **Componenti.** Elenco di righe con importo allineato e numeri tabellari (0016); dettaglio in pannello.
- **Misure.** Le tabelle di dati sono tra le eccezioni al riflusso [S31], ma su 390 px l'elenco diventa righe a due righe (nome e importo, stato e data): scelta di progetto.
- **390.** Righe, dettaglio a tutto schermo. **768.** Come 390. **1440.** Elenco più dettaglio.
- **Vuoto.** Come per Clienti [S44].

### 6.11 Impostazioni

- **Struttura.** 6 voci come in 0020: Studio; Persone e agenti; Intelligenza artificiale; Collegamenti; Notifiche e aspetto; Avanzate. Categorie a sinistra e dettaglio a destra [S24]. Ricerca nelle impostazioni [S18].
- **Intelligenza artificiale.** Un gruppo per fornitore con il logo; una riga per account con nome leggibile, pallino di stato, barra della quota, token di oggi; Prova, Limite, Disattiva e Scollega nel menu «...» (0020). Le richieste di permesso e i modelli per agente si leggono come «impostazioni dell'agente», non come pagina tecnica (audit 28).
- **Collegamenti.** Una riga per servizio con logo piccolo, nome, stato (collegato, da collegare), un solo pulsante; la porta unica «Collega» (audit 28). Logo monocromatico a contorno nell'interfaccia [S2].
- **Layout.** Antigravity separa le preferenze di interfaccia in un posto («Interface Layout» in Impostazioni > Generale) [S7]: er0s può avere «Linguaggio: semplice / tecnico» come interruttore, ispirato a [S7] (nessuna fonte che lo vincoli).
- **Misure.** Riga minima 44 px con puntatore grossolano [S27]; testo di aiuto 13 px sotto l'etichetta (0016); interruttore con area di 44 px; campi a 16 px [S51]. Altezza di riga a puntatore fine: nessuna fonte, scelta di progetto.
- **390.** Elenco di categorie a tutta pagina, poi la categoria [S24]; azioni secondarie nel foglio «...». **768.** Come 390 se `W` < 840, altrimenti due pannelli. **1440.** Categorie 240, contenuto fino a 720; sopra 1200 gli elementi dei gruppi si affiancano in colonne (0020).
- **Vuoto.** «Nessun motore collegato» con «Collega Claude» o «Collega Antigravity» come un solo pulsante [S44].

### 6.12 Assistente vocale

- **Struttura.** Un pulsante microfono nel compositore (sempre) e una pillola di stato nella barra superiore quando il microfono è aperto [S6][S19]. Il widget flottante con parola di attivazione è opzionale e spento di default (nessuna fonte, scelta di progetto: le fonti sulla privacy raccomandano di separare ascolto e registrazione [R]).
- **Stati e segnali.** A riposo, ascolto della parola, registrazione, elaborazione, parlante, pausa, errore, spento; suono all'avvio e alla fine del parlato [S53, specifico Alexa Auto]; trascrizione modificabile prima dell'invio [S6]; riassunto a fine sessione [S9]; errore «Non riesco a collegarmi» con riprova [S9].
- **Sicurezza.** Azioni distruttive e approvazioni solo con un clic [S9]; una sola sessione vocale attiva [S9]; avviso esplicito su dove va l'audio e dove resta la trascrizione [S9: Google dichiara che l'audio va ai suoi server].
- **Misure.** Pulsante microfono 44 px [S27]. Dimensione di un eventuale pulsante flottante: nessuna fonte, scelta di progetto. Non deve coprire la barra in basso né il compositore (focus non coperto [S32]).
- **390.** «Parla» in pressione nel compositore; modalità a tutto schermo con trascrizione in tempo reale; niente ascolto in background su iOS [S41]. **768.** Come 390. **1440.** Pillola in alto a destra più scorciatoia da tastiera; parola di attivazione solo a scheda in primo piano.
- **Privacy.** Indicatore dell'app più punto arancione o verde del sistema [S56]; impostazione per spegnere l'ascolto e visibilità di quando è acceso.

### 6.13 PWA (installazione e comportamento)

- Manifest con nome, `short_name`, icone 192 e 512, `start_url`, `display: standalone`, colore di sfondo e del tema [S38][S39]. Next.js: `app/manifest.ts` [S39].
- iOS: non c'è `beforeinstallprompt`; mostrare le istruzioni «Condividi, poi Aggiungi alla schermata Home» quando `display-mode: standalone` non è attivo [S39]. Da iOS 26 la Home apre come app web di default [S37].
- Safe area: `viewport-fit=cover` e padding con `env(safe-area-inset-*)` [S33][S34]. Tastiera: `interactive-widget=resizes-content` [S33]; verifica in standalone su iOS 26 perché ci sono regressioni su `visualViewport` e `100dvh` [S40, segnalazioni WebKit].
- Push: iOS 16.4 e oltre, solo se installata [S39]; service worker con intestazioni di sicurezza e `Cache-Control: no-cache` [S39]. Offline: `useOffline` sperimentale in Next oppure Serwist [S39] (dipendenza nuova: via libera del titolare).
- Test obbligatori: 390 (iPhone), 412 (Android), 768, 1024, 1280, 1440, 1920 (0016).

---

## 7. Da fare / Da non fare

### Da fare

1. Una sola gerarchia di sidebar: storico, fissati, progetti, ricerca in cima; sidebar più silenziosa del contenuto [S10][S4][S20].
2. Soglie sul contenitore (`@container`) e finestre 600 / 840 / 1200 / 1600 [S23][S35].
3. Elenco e dettaglio affiancati da 840; un pannello alla volta sotto; il dettaglio non in modale [S24].
4. Su telefono una barra in basso con 3-5 voci, un cassetto per il resto [S25][S16][S13].
5. Tocchi da 44 px su touch, 24 px minimo sul resto [S26][S27][S2]; campi a 16 px [S51].
6. `viewport-fit=cover`, `env(safe-area-inset-*)`, `interactive-widget=resizes-content`, `scroll-padding` per il focus [S33][S34][S32].
7. Lavoro dell'agente come registro di passi con viste Dettagliata, Normale, Riassunto, e piano modificabile prima dell'esecuzione [S3][S42][S7].
8. Richieste di approvazione agganciate sopra il compositore e raccolte in una Inbox unica; mostrare l'effetto concreto [S7][S8][S42].
9. Approvazioni distruttive e di soldi, firme e legale solo con un clic, mai a voce [S9].
10. Grafo locale di default, filtri, etichette che sfumano, elenco testuale equivalente [S46][S47][S48][S31].
11. Voce: indicatore sempre visibile, suono d'avvio, trascrizione modificabile, una sola sessione vocale [S6][S9][S53].
12. Impostazioni come categorie con dettaglio, con ricerca [S24][S18].
13. Stati vuoti con frase breve e il pulsante che riempie [S44].
14. Un solo componente per campo, per menu di filtro e per scheda di vista (audit G4, G9) [S11].
15. `prefers-reduced-motion` rispettato, con dissolvenza al posto dell'animazione [S36].
16. Contrasto verificato su ogni coppia di token, compresi i bordi dei campi [S30].

### Da non fare

1. Togliere dalla sidebar ciò che si usa ogni giorno (storico, progetti, chat) [S20][S21].
2. Usare il giallo `#F2C230` su fondo chiaro come testo o come unico segnale (1,68:1, calcolo mio) [S30].
3. Fidarsi della palette crema più accento caldo per sembrare originali [S50].
4. Una modale per ogni dettaglio; due passi per arrivare alla scheda [S24, audit G10].
5. Una griglia di riquadri di pari peso; riquadri KPI a zero [S10, audit G8].
6. `maximum-scale=1` per fermare lo zoom di iOS: blocca lo zoom a tutti [S51].
7. Approvazioni chieste dopo l'effetto; approvazione che nasconde il carico utile [R: setproduct].
8. Ascolto in background su iOS promesso come funzione: la PWA perde il microfono [S41].
9. Il grafo con tutte le note come vista predefinita [S48].
10. Nuove dipendenze per voce, grafica o PWA (Porcupine, AI Elements, Serwist) senza il via libera del titolare [S52][S43][S39, regola del progetto].
11. Barra in basso con più di cinque voci [S25].
12. Gradienti viola, testo con gradiente, emoji come icone, ombre ovunque, tre card uguali [S49].
13. Testo sotto i 12 px o campi sotto i 16 px su telefono [S2][S51].
14. Affermare «consegnato» senza provare a 390, 768 e 1440 (0020; skill `human-browser-stress-test`).

---

## 8. Lacune e cose non verificate

- Struttura completa della pagina Impostazioni di claude.ai e la barra in basso dell'app Claude del 20 novembre: non verificato (la pagina della testata non si è lasciata leggere; le note di rilascio ufficiali dicono solo «aspetto rinnovato, iOS 26»).
- Apple HIG (tab bar, sidebar, bersagli): la pagina non ha restituito testo. Il 44 pt è citato da [S2] «secondo Apple HIG e Material», non letto alla fonte.
- Material 3 «canvas layouts» oltre al list-detail e al supporting pane: non trovati.
- Notion su telefono, Linear su telefono, Raycast e Dia su telefono: nessuna fonte.
- Grafo su telefono: nessuna fonte.
- Widget vocale flottante e dimensioni: nessuna fonte.
- Durata e curve dell'animazione: nessuna fonte.
- Gran parte delle linee guida sugli agenti viene da blog di pratica [S42][R]; nessuno standard. Le soglie numeriche (tre domande, più di tre passi, oltre 30 secondi, oltre 3 volte il costo) sono opinioni di un autore: usarle come punto di partenza da provare con utenti dello studio.
- iOS 26: le regressioni su `visualViewport`, `dvh`, safe area vengono da segnalazioni WebKit e forum Apple; stato dei bug da ricontrollare sulla versione di destinazione [S40].
- Il motore di parola di attivazione citato richiede una chiave del fornitore e il via libera del titolare; nessuna fonte su alternative aperte.

---

## 9. Bibliografia

Livello: P primaria, S secondaria, R solo estratto di ricerca. Data di lettura 27/11/2026.

**Claude e Anthropic**
- [S1] P. Claude, note di rilascio. https://support.claude.com/en/articles/12138966-release-notes
- [S2] P. Claude, linee guida di design per app MCP (token, pannelli, mobile, tocchi). https://claude.com/docs/connectors/building/mcp-apps/design-guidelines.md
- [S3] P. Anthropic, «Redesigning Claude Code on desktop for parallel agents», 14/4/2026. https://claude.com/blog/claude-code-desktop-redesign
- [S4] S. Sintesi del thread di Joelle Weinstein, 31/10/2026. https://agihunt.info/en/e/1a18de4f599c50873791a217b9d
- [S5] S. Type.today, «Styrene in use: ANTHROP\C», 4/4/2024. https://type.today/en/journal/anthropic
- [S5b] R, non verificato. RuntimeWire, rinnovo mobile di Claude. https://runtimewire.com/article/claude-mobile-redesign-code-projects-artifacts-tab-bar

**Google Antigravity**
- [S6] P. Antigravity, blog «Subagents, hooks, scheduled tasks, agent management, voice», 19/5/2026. https://antigravity.google/blog/google-io-2026-feature-deep-dive/
- [S7] S. Guida a Antigravity 2.0 (layout, Overview, permessi, due layout). https://byharshal.com/blog/google-antigravity-2-0-updates-manager-mode-ui-guide
- [S8] S. Emberglow, notifiche e Inbox. https://emberglow.dev/blog/antigravity-notifications
- [S8b] R. Forum Google AI, «Did they remove the inbox in agent manager?». https://discuss.ai.google.dev/t/did-they-remove-the-inbox-in-agent-manager/126943
- [S9] S. Enjoy, Voice Mode di Antigravity, 21/11/2026. https://enjoy.dev/blog/antigravity-remote-agents-voice-mode/

**Linear**
- [S10] P. Linear, «A calmer interface for a product in motion», 12/3/2026. https://linear.app/now/behind-the-latest-design-refresh
- [S11] P. Linear, changelog «UI refresh», 12/3/2026. https://linear.app/changelog/2026-03-12-ui-refresh
- [S12] P. Linear, «How we redesigned the Linear UI», 2024. https://linear.app/now/how-we-redesigned-the-linear-ui

**Altri prodotti**
- [S13] P. Vercel, rilascio della nuova navigazione, 26/2/2026. https://vercel.com/changelog/dashboard-navigation-redesign-rollout
- [S14] P. Notion, «A new sidebar, built for focus». https://www.notion.com/help/sidebar
- [S15] R. 9to5Mac, app iPhone «Agents» di Notion, 7/7/2026. https://9to5mac.com/2026/07/07/notion-just-launched-a-brand-new-iphone-app-called-agents/
- [S16] P. Superhuman, rinnovo delle app mobili, 1/9/2026. https://blog.superhuman.com/we-redesigned-superhuman-mail-for-ios-and-android/
- [S16b] R. Analisi di design di Superhuman. https://blakecrosley.com/guides/design/superhuman
- [S17] P. Raycast, «The New Raycast», 14/5/2026. https://raycast.com/blog/the-new-raycast
- [S18] P. Raycast, novità della v2. https://manual.raycast.com/new-in-v2.md
- [S19] P. Dia, registro delle versioni 2026. https://www.diabrowser.com/changelog
- [S20] P. OpenAI, note di rilascio di ChatGPT. https://help.openai.com/en/articles/6825453-chatgpt-release-notes
- [S20b] S. Forum OpenAI, impostazioni a pagina intera. https://community.openai.com/t/please-add-a-classic-ui-option-for-the-sidebar-and-settings/1400740
- [S21] S. Daring Fireball, 17/7/2026. https://daringfireball.net/linked/2026/07/17/openai-chatgpt-mess
- [S22] S. Manton Reece, 21/7/2026. https://www.manton.org/2026/07/21/openai-continues-to-fix-design.html

**Standard e piattaforme**
- [S23] P. Android, classi di dimensione della finestra. https://developer.android.com/develop/adaptive-apps/guides/use-window-size-classes
- [S24] P. Android, layout elenco-dettaglio. https://developer.android.com/develop/adaptive-apps/guides/list-detail
- [S25] P. Android, barra di navigazione. https://developer.android.com/develop/ui/compose/components/navigation-bar
- [S26] P. WCAG 2.2, 2.5.8 Target Size (Minimum). https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- [S27] P. WCAG 2.2, 2.5.5 Target Size (Enhanced). https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html
- [S28] P. WCAG 2.2, 1.4.8 Visual Presentation. https://www.w3.org/WAI/WCAG22/Understanding/visual-presentation.html
- [S29] P. WCAG 2.2, 1.4.12 Text Spacing. https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html
- [S30] P. WCAG 2.2, 1.4.3 Contrast (Minimum). https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- [S31] P. WCAG 2.2, 1.4.10 Reflow. https://www.w3.org/WAI/WCAG22/Understanding/reflow.html
- [S32] P. WCAG 2.2, 2.4.11 Focus Not Obscured. https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html
- [S33] P. MDN, meta viewport (`viewport-fit`, `interactive-widget`). https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport
- [S34] P. MDN, `env()` e `safe-area-inset-*`. https://developer.mozilla.org/en-US/docs/Web/CSS/env
- [S35] P. MDN, container queries. https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries
- [S36] P. MDN, `prefers-reduced-motion`. https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- [S37] P. WebKit, novità di Safari 26 (app web di default). https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-in-safari-26-beta/
- [S38] P. web.dev, criteri di installabilità. https://web.dev/articles/install-criteria
- [S39] P. Next.js, guida alle PWA (aggiornata 30/7/2026). https://nextjs.org/docs/app/guides/progressive-web-apps
- [S40] S. Bug WebKit su `viewport-fit` e tastiera in iOS 26. https://bugs.webkit.org/show_bug.cgi?id=300523 e https://developer.apple.com/forums/thread/803987
- [S41] S. Bug WebKit su microfono nelle PWA in background. https://bugs.webkit.org/show_bug.cgi?id=236509

**Pattern agenti, vuoti, lettura, grafo, voce, slop**
- [S42] S. Setproduct, «16 AI agent UI design patterns», 21/9/2026. https://www.setproduct.com/blog/ai-agent-ui-design-patterns
- [S43] R. Vercel AI Elements. https://elements.ai-sdk.dev/
- [S44] P. NN/g, stati vuoti nelle applicazioni complesse. https://www.nngroup.com/articles/empty-state-interface-design/
- [S45] S. Baymard, lunghezza di riga. https://baymard.com/blog/line-length-readability
- [S46] P. Cambridge Intelligence, «How to fix hairballs». https://cambridge-intelligence.com/how-to-fix-hairballs/
- [S47] P. Obsidian, grafo. https://obsidian.md/help/plugins/graph
- [S48] S. XDA, il grafo locale di Obsidian. https://www.xda-developers.com/ignored-obsidian-graph-view-for-years-but-i-was-looking-at-the-wrong-graph/
- [S49] S. Agent Design, «How to stop AI-generated UI looking templated». https://agent-design.com/blog/stop-ai-ui-looking-templated
- [S50] S. avoid-ai-design (famiglia «crema più terracotta»). https://github.com/funboy322/avoid-ai-design
- [S51] S. Stefan Judis, Safari iOS e campi da 16 px. https://www.stefanjudis.com/notes/mobile-safari-doesnt-zoom-into-form-inputs-with-minimum-16px
- [S52] P del fornitore. Picovoice Porcupine per il web. https://www.npmjs.com/package/@picovoice/porcupine-web
- [S53] R. Alexa Auto, invocazione (segnale sonoro, stato di pensiero). https://developer.amazon.com/en-US/docs/alexa/alexa-auto/invoking-alexa.html
- [S56] S/R. Indicatori di privacy del sistema. https://source.android.com/docs/core/permissions/privacy-indicators e https://bgr.com/tech/android-12-features-vs-iphone-privacy-camera-microphone-use-indicators/
