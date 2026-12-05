# Piano UI "backoffice come Claude" (notte 5/12/2026)

Ramo: `lavoro/ui-come-claude`. Autore: sessione frontend. Fonte di stile: `getdesign.md/claude` (struttura,
spazi, densita, gerarchia, barra laterale, chat al centro con artefatti accanto, Ctrl+K, stati vuoti e di
caricamento, animazioni). **Del marchio restano solo i token di er0s:** colori (`tokens.css`), logo (`Mark.tsx`)
e nomi. Mai marchio Anthropic, mai i caratteri Copernicus/StyreneB.

## REGOLE PRESE DA DESIGN.md (adattate a er0s)

1. **Tela calda e densa.** Una sola tela (`--color-bg`) con superfici sopra (`--color-surface`,
   `--color-raised`). I token di er0s restano quelli: non si introduce una quarta tinta. La profondita viene
   dal contrasto tra superfici, non dalle ombre (usare `--shadow-card` solo dove serve).
2. **Gerarchia tipografica a tre livelli.** Titolo di pagina (`--fs-page-title`), titolo di scheda
   (`--fs-card-title`), corpo (`--fs-body`), meta (`--fs-meta`). Peso medio 500 per i titoli, 400 per il testo.
   Nessuna scala nuova: si usano i `--fs-*` esistenti.
3. **Ritmo di spaziatura unico.** Griglia a 4 px (`--space-1..16`). Padding interno delle card `--space-4`/
   `--space-5`. Distanza fra blocchi `--space-6`. Niente valori a caso inline.
4. **Barra laterale corta.** Al massimo 7 voci di primo livello. Tutto il resto si raggiunge da Ctrl+K e dalle
   schede dentro le pagine.
5. **Chat al centro.** La chat e una colonna centrata (`--w-column`), larga uguale su ogni schermo, con il
   pannello artefatti accanto (`--w-side-panel`) che si apre a destra a schermo largo e sotto sul telefono.
6. **Ctrl+K e il centro di comando.** Ricerca unica che trova sezioni, clienti, conversazioni e azioni rapide,
   con frecce da tastiera e invio. Aggiungere "Comandi" (nuova chat, cambia tema, vai a...).
7. **Stati come promesse.** Ogni dato passa da `Gate`/`Empty`: caricamento con scheletro della stessa forma,
   vuoto con una frase e il pulsante che lo riempie, errore con "Riprova". Gia presenti in `core-ui.tsx`.
8. **Liste corte.** Prima i primi 10-20 elementi, poi ricerca e filtri, raggruppamento per data o tipo, e
   "Mostra altri". Mai muri di righe. I dettagli si aprono al clic (divulgazione progressiva).
9. **Animazioni sobrie.** Transizioni brevi e con uscita `prefers-reduced-motion`. Nessuna animazione nuova
   senza il blocco `reduce`.
10. **Aree di tocco 44 px** col dito (`--w-touch-target`), fuoco visibile (`--color-info` come anello).
11. **Marchi esterni** sempre con `BrandMark`/`BrandName`.

## UI-00 ARCHITETTURA (prima di tutto il resto)

### 1. INVENTARIO COMPLETO (menu, schede, pannelli, azioni)

**Barra laterale** (fonte: `src/lib/nav.ts`, `navGroups` + `visibleGroups`), oggi 11 voci:

- `panoramica` "Panoramica" (blocco nessuno) -> schede: panoramica, approvals, calendario, operazioni, automations, browser
- `chat` "Chat" -> chat (nascosta dalla sidebar, raggiunta da "Nuova chat" e dai Recenti)
- `clienti` "Clienti" (blocco "Archivio") -> crm, leads, contratti
- `messaggi` "Messaggi" -> posta, whatsapp, conversazioni
- `marketing` "Marketing" -> marchi, contenuti, produzioni, siti, vendita
- `documenti` "Documenti" -> documenti, archivio, drive
- `artefatti` "Artefatti" -> artefatti, modelli
- `contabilita` "Contabilita" -> cont_panoramica, cont_fatture, cont_banca, cont_f24, cont_aml, abbonamenti
- `presenze` "Presenze" -> presenze
- `brain` "Brain" -> brain
- `mcp` "Market" -> mcp
- `impostazioni` "Impostazioni" (footer) -> studio, identity, agenti, access, collegamenti, notifiche

**In cima alla sidebar:** "Nuova chat" (`Sidebar.tsx:239`), ricerca (`.search-btn`), Recenti (max 12,
`Sidebar.tsx:91`), campanella notifiche (`NotificationBell`), menu account (`AccountMenu`).

**Intestazione mobile:** menu, marchio, campanella, ricerca (`Dashboard.tsx:716`). Barra bassa mobile
(`MobileBottomBar`): 5 destinazioni scelte da `groups`.

**Schede dentro le pagine** (`?tab=...&sub=...`), fonte `nav.ts` `settingsParts` e i singoli viste:

- Impostazioni > Access: Motori AI, Voce (`settingsParts.access`)
- Impostazioni > Collegamenti: Servizi e account, Contabilita, Portale clienti, Architettura Bus
- Impostazioni > Notifiche e sistema: Notifiche, Sistema (dir), Sicurezza (dir), Giudice, Chiavi e webhook (dir), Supporto (dir)
- Contabilita: Panoramica conti, Fatture, Banca, F24, Antiriciclaggio, Abbonamenti (+ Scadenze come vista interna)

**Pannelli e finestre:** ricerca Ctrl+K (`SearchDialog.tsx`), rinomina chat (`Sidebar.tsx:303` e
`ChatView.tsx:628`), elimina chat (`ConfirmActionDialog`), pannello artefatti (`Sidebar/ArtifactDialog`),
composer (`Composer.tsx`), cronologia (`HistoryPopover.tsx`), notifiche (`NotificationBell`), voce (`WakeWidget`).

**Azioni utente diffuse:** nuova chat, cambia tema (sidebar, menu account, ricerca), esporta markdown/JSON chat,
rinomina/elimina chat, approva/rifiuta (Panoramica e Approvazioni), filtra per cliente (barra scope).

### 2. DUPLICATI (la stessa funzione in piu posti, scegliere UN posto)

| Funzione | Posto 1 | Posto 2 (o 3) | Posto scelto |
|---|---|---|---|
| Rinomina chat | `Sidebar.tsx:303` | `ChatView.tsx:628` | Estrarre in un componente solo; comando sia in chat sia in sidebar |
| Voci menu chat (Rinomina/Esporta MD/Esporta JSON/Elimina) | `Sidebar.tsx:284` | `ChatView.tsx` (HistoryPopover, ActionMenu) | Una costante unica dei comandi |
| Azione "nuova chat" | Sidebar "Nuova chat" | Ricerca "Azioni rapide" | Entrambe legittime (scorciatoia), stesso handler |
| Cambio tema | Sidebar menu account | Ricerca "Azioni rapide" | Entrambe legittime, stesso hook `useTheme` |
| Impostazioni nel menu account | `AccountMenu` "Impostazioni" | Sidebar voce footer | Footer resta la casa; il menu account ci rimanda |
| Approvazioni | Riquadro in Panoramica (decide in loco) | Pagina Approvazioni | Entrambe: il riquadro e una scorciatoia, la pagina e la casa |
| Scadenze contabili | Contabilita (vista interna) | Ricerca come voce extra | Resta vista interna della Contabilita |

### 3. FUORI POSTO (sezioni sotto una voce che non c'entra)

| Cosa | Dov'e oggi | Dove va |
|---|---|---|
| `vendita` (Offerte e piani) | dentro "Marketing" | "Conti" (e vendite/fatturazione) |
| `abbonamenti` | dentro "Contabilita" | resta in "Conti" (coerente) |
| `presenze` (ferie/turni) | voce a se stante | "Clienti" no: e personale dello studio. Va in "Impostazioni" > Persone? **Decisione:** resta raggiungibile da Ctrl+K, e come scheda di "Conti" (economia del personale) |
| `brain` (grafo conoscenza) | voce a se stante | "Studio" (conoscenza dello studio) + Ctrl+K |
| `mcp` (Market competenze) | voce a se stante | "Studio" + Ctrl+K (gia collegato da Collegamenti > Market) |
| `browser` (profili social/siti) | dentro "Panoramica" | "Sito e social" (profili dei social e dei siti) |
| `contratti` (GDPR/DPA) | dentro "Clienti" | "Impostazioni" > Legale? **Decisione:** resta tab di "Clienti" (documenti del cliente) |
| `modelli` (template documenti) | dentro "Artefatti" | "Posta e documenti" (e un template) |

### 4. NUOVA STRUTTURA (stile claude.ai per un Company OS)

Massimo 7 voci. Raggruppate per quello che il titolare fa in un giorno:

1. **Chat** - parlare con er0s (colonna centrata, artefatti accanto).
2. **Oggi** - panoramica, approvazioni, calendario, attivita, automazioni. "Cosa serve fare adesso".
3. **Posta e documenti** - posta, whatsapp, conversazioni, documenti, artefatti, archivio, drive, modelli.
4. **Clienti** - crm, leads, contratti.
5. **Conti** - contabilita (panoramica, fatture, banca, f24, aml), abbonamenti, vendita, presenze.
6. **Studio** - marchi, contenuti, produzioni, siti, brain, market, browser (il marchio, i contenuti, il sapere).
7. **Impostazioni** (in fondo) - studio, persone, agenti, motori AI e voce, collegamenti, notifiche e sistema.

Tutto il resto (Market, Brain, Browser, Lavoro storico, Analytics) e **sempre** raggiungibile da Ctrl+K. I
vecchi link `?tab=...` continuano a funzionare: `resolveNavigation` e `legacyEntries` restano la garanzia, e si
aggiunge un rinvio per ogni voce spostata.

### 5. LISTE CORTE (regola per ogni elenco)

- Prima i primi 10-20 elementi, non tutti.
- Sopra l'elenco: ricerca e filtri (pillole con conteggio, `FilterPills`).
- Raggruppamento per data o per tipo (come i Recenti per giorno).
- "Mostra altri" in fondo per allungare.
- Dettagli al clic (divulgazione progressiva), mai tutto aperto.

### 6. TABELLA "c'era -> dov'e ora" (prova che nessuna funzione sparisce)

| Funzione / voce | Dov'era | Dov'e ora |
|---|---|---|
| Panoramica | sidebar "Panoramica" | "Oggi" (prima scheda) |
| Approvazioni | scheda di Panoramica | "Oggi" (scheda) + riquadro in Panoramica |
| Calendario | scheda di Panoramica | "Oggi" (scheda) |
| Attivita (`operazioni`) | scheda di Panoramica | "Oggi" (scheda) |
| Automazioni | scheda di Panoramica | "Oggi" (scheda) |
| Browser | scheda di Panoramica | "Studio" (scheda) + Ctrl+K |
| Chat | sidebar (nascosta) | "Chat" (prima voce) |
| Posta | "Messaggi" | "Posta e documenti" |
| WhatsApp | "Messaggi" | "Posta e documenti" |
| Conversazioni | "Messaggi" | "Posta e documenti" |
| Documenti | "Documenti" | "Posta e documenti" |
| Archivio studio | "Documenti" | "Posta e documenti" |
| Drive | "Documenti" | "Posta e documenti" |
| Artefatti | "Artefatti" | "Posta e documenti" |
| Modelli | "Artefatti" | "Posta e documenti" |
| Clienti (CRM) | "Clienti" | "Clienti" |
| Leads | "Clienti" | "Clienti" |
| Contratti | "Clienti" | "Clienti" |
| Contabilita (pan/fatture/banca/f24/aml) | "Contabilita" | "Conti" |
| Abbonamenti | "Contabilita" | "Conti" |
| Offerte e piani (`vendita`) | "Marketing" | "Conti" |
| Presenze | voce a se | "Conti" (scheda) + Ctrl+K |
| Marchi | "Marketing" | "Studio" |
| Contenuti | "Marketing" | "Studio" |
| Produzioni | "Marketing" | "Studio" |
| Siti | "Marketing" | "Studio" |
| Brain | voce a se | "Studio" (scheda) + Ctrl+K |
| Market (`mcp`) | voce a se | "Studio" (scheda) + Ctrl+K |
| Impostazioni (studio/persone/agenti/access/collegamenti/notifiche) | footer | footer (invariato) |

Nessuna voce sparisce: o resta, o si sposta, o si unisce al suo doppione.

## BIGLIETTI (con stato)

Priorita: guscio -> chat -> panoramica -> posta -> documenti -> approvazioni -> impostazioni -> altre.

- [ ] **UI-00** Guscio: barra laterale a 7 voci, `navGroups` riorganizzato, rinvii per i link vecchi, Ctrl+K.
- [ ] **UI-01** Barra laterale: densita, icone, righe Recenti corte, raggruppamento per giorno.
- [ ] **UI-02** Ctrl+K: sezioni, comandi rapidi, ricerca clienti e conversazioni, stato vuoto.
- [ ] **UI-ART** Artefatti come Claude (vedi `ARTEFATTI-COME-CLAUDE-2026-12-05.md`).
- [ ] **UI-03** Chat: colonna centrata, composer, stato vuoto, pannello artefatti accanto.
- [ ] **UI-04** Panoramica ("Oggi"): riquadri, gerarchia, stato vuoto.
- [ ] **UI-05** Posta: lista corta, filtri, raggruppamento, lettore accanto.
- [ ] **UI-06** Documenti: griglia/lista, filtri, "mostra altri".
- [ ] **UI-07** Approvazioni: righe, dettaglio, stato vuoto.
- [ ] **UI-08** Impostazioni: sezioni in un posto solo, pillole parti.
- [ ] **UI-09** Altre pagine: Clienti, Conti, Studio.

Per ogni biglietto, in coda al file, si aggiorna la lista "c'era / c'e ancora" della pagina toccata.
