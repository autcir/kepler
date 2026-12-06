# Ondata 3: compositore e menu

## Obiettivo
Il compositore è compatto: campo di testo, poi una riga con «+», modello, permessi, microfono se c'è, invio tondo. Nella pagina di nuova conversazione, sopra il campo, ci sono tre scelte: dove gira, progetto, ramo o worktree. I menu hanno lo stile misurato (raggio 12, margine 4, titolo 12 px in tono spento, righe con icona e descrizione).

## File da toccare
- `src/renderer/src/command-center/views/Composer.tsx` (ex `AntigravityComposer.tsx`, rinominato nell'ondata 1)
- `src/renderer/src/command-center/components/ActiveWorkspaceCanvas.tsx`
- `src/renderer/src/command-center/agentManagerHelpers.ts`
- `src/renderer/src/command-center/apiClient.ts`
- `src/shared/storeCatalog.ts`
- `src/server/brain/router.ts` (solo una rotta in lettura, vedi punto 3)
- `src/renderer/src/command-center/commandCenter.css`

## Cosa fare
1. Altezza del compositore a riposo 80 px (±4), raggio `--kp-radius-20`, ombra `--kp-shadow-composer`. Una sola riga di comandi. «Attach» entra nel menu «+». La scritta «Cmd+Enter to send» sparisce: Invio manda, Maiuscolo+Invio va a capo (la scelta diversa sta nelle impostazioni, ondata 7).
2. Menu «+», titolo «Aggiungi contesto»: File, Cartella, Menzioni, Azioni, Browser. Le azioni DevOps di oggi (squadra di tre agenti e le altre) stanno sotto «Azioni».
3. Menu del modello: in cima «Automatico», che mostra sotto il modello che il banco sceglierebbe per il verticale scelto (usa `chooseRoute` di `src/server/brain/routeTable.ts:142` tramite una rotta `GET /brain/route-preview?vertical=` in sola lettura). Poi i modelli Claude. Poi il gruppo «Gratuiti» con i modelli presenti nella tabella delle rotte e lo stato del fornitore (`loadEnginesState`). In fondo «Vedi banco» che apre la vista del banco.
4. Menu dei permessi con quattro livelli: «Chiedi sempre», «Predefinito», «Automatico», «Senza conferme». Il livello va nella missione e il server lo rispetta. Sotto i livelli, una riga fissa non cliccabile: «Controlli di Kepler sempre attivi». Nessun livello spegne `scripts/commandGuard.mjs`.
5. Menu «@»: Regole (file di regole del repo), Conversazioni, Verticali, File. Menu «/»: i cinque workflow di oggi più `/btw` (domanda a lato, ondata 4), `/compatta`, `/pianifica` (apre il modulo delle automazioni, ondata 8), `/piano`, `/intervista`, `/squadra`, `/impara`, e le skill installate.
6. Pagina di nuova conversazione: frase di benvenuto 20 px al centro, compositore largo 770 px. Sopra il campo: «Questo computer» o un runner Herdr remoto, progetto, ramo. Il menu del ramo ha ricerca, dice dove ogni ramo è già estratto e finisce con «Lavora in un worktree nuovo» (usa la creazione di worktree già presente in `KeplerRightSidebar.tsx:224`).

## Criteri verificabili
- P3-1: a 1440x900 il compositore vuoto è alto 80 px (±4) in una conversazione aperta.
- P3-2: un test del server prova che `GET /brain/route-preview` restituisce il modello di `chooseRoute` per una tabella di prova e rifiuta un verticale sconosciuto con 400.
- P3-3: un test prova che il livello «Senza conferme» lascia comunque bloccato `pkill` dal filtro dei comandi.
- P3-4: Invio manda, Maiuscolo+Invio va a capo (test sul componente).
- P3-5: i menu si chiudono con Esc e restituiscono il focus al pulsante che li ha aperti.
- P3-6: tutti i titoli dei menu hanno la sola maiuscola iniziale (nessun `text-transform: uppercase` nei menu).
