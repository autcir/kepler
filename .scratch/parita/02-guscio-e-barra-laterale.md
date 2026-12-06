# Ondata 2: guscio dell'app e barra laterale

## Obiettivo
La struttura di Kepler segue le proporzioni di Antigravity: barra in alto unica da 40 px, barra laterale da 256 px con le conversazioni fissate e raggruppate per progetto, contenuto al centro su una superficie con raggio 12 e margine 8, pannello laterale a schede aperto solo quando serve.

## File da toccare
- `src/renderer/src/command-center/CommandCenterApp.tsx`
- `src/renderer/src/command-center/components/KeplerTopBar.tsx`
- `src/renderer/src/command-center/components/KeplerLeftSidebar.tsx`
- `src/renderer/src/command-center/components/KeplerRightSidebar.tsx`
- `src/renderer/src/command-center/workspaceLayout.ts`
- `src/renderer/src/command-center/commandCenter.css`

## Cosa fare
1. Barra in alto: logo, nascondi barra laterale, indietro, avanti, cerca. A destra, solo il pulsante del pannello laterale e un menu «altro». Le icone di editor, terminale e browser passano nella pagina «+» del pannello (ondata 5) e restano raggiungibili dalla palette.
2. Barra laterale, dall'alto: «Nuova conversazione» (pulsante pieno con bordo, raggio 8), Automazioni, Personalizzazioni, poi la sezione «Fissate», poi «Progetti» con le conversazioni dentro ogni progetto e la loro età («6 g»), poi in fondo Impostazioni e il profilo. Inbox, Agenti, Workflow, Conoscenza, Playground e Specialisti restano come voci di una sezione «Strumenti» piegabile, chiusa all'avvio. Nessuna voce sparisce.
3. Ogni riga di conversazione ha, al passaggio del mouse o al focus, «Archivia» e il menu «altro». Le prime nove fissate hanno Ctrl+1-9.
4. Pannello di destra: una sola fila di schede. Le sottoschede di oggi (Live Caps, Models, Mandates, Daemon e le schede dei file) diventano voci della pagina «+» del pannello. Il pannello si apre e si chiude con Ctrl+Shift+B.

## Criteri verificabili
- P2-1: a 1440x900 la barra laterale è larga 256 px (±1) e la barra in alto 40 px (±1).
- P2-2: ogni voce che c'era nella barra laterale prima del cambio è raggiungibile in al massimo due clic. Elenco nell'esito.
- P2-3: con il pannello chiuso, il centro occupa tutta la larghezza meno la barra laterale.
- P2-4: un test prova che Ctrl+1 apre la prima conversazione fissata.
- P2-5: tutte le righe hanno area di tocco 44 px e focus visibile (controllo con Tab su 10 righe).
- P2-6: a 390x844 la barra laterale diventa un cassetto e niente scorre in orizzontale.
