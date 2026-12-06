# Ondata 8: pagina delle automazioni

## Obiettivo
Una pagina «Automazioni» con tre elenchi (Pianificate, Sempre attive, In pausa) e le colonne «Prossima esecuzione» e «Ultima esecuzione». «Nuova» apre un modulo semplice su una colonna. «Crea con un prompt» apre una conversazione nuova con il comando `/pianifica` già scritto, che guida la persona. Sotto ci sono i workflow di oggi: niente si perde.

## File da toccare
- una vista nuova `src/renderer/src/command-center/views/AutomationsView.tsx`
- `src/renderer/src/command-center/views/WorkflowsView.tsx` (riuso della pianificazione a `:341`)
- `src/server/workflows/proposal.ts` (oggi solo intervalli in minuti a `:18`)
- `src/server/brain/morningBench.ts` (il banco del mattino compare come automazione di sistema in sola lettura)
- `src/renderer/src/command-center/apiClient.ts`
- `src/renderer/src/command-center/CommandCenterApp.tsx`

## Cosa fare
1. Modulo: titolo (obbligatorio), modello (lo stesso menu dell'ondata 3), «Stessa conversazione ogni volta» o «Conversazione nuova ogni volta», attivatore «Pianificata» con «Ogni giorno», «Giorni feriali», «Ogni settimana» o «Ogni N minuti», ora e fuso, istruzioni (obbligatorie). Accanto ai campi obbligatori il segno «Obbligatorio» in giallo finché sono vuoti.
2. Lato server: la pianificazione accetta un orario giornaliero con fuso oltre agli intervalli. L'automazione gira come un workflow con un solo nodo «agente» che manda le istruzioni a un verticale.
3. Ogni riga dell'elenco: nome, regola leggibile («Ogni giorno alle 9:15»), prossima e ultima esecuzione, menu con Esegui ora, Pausa, Modifica, Elimina (Elimina chiede conferma).
4. Il banco del mattino compare come riga di sistema con prossima esecuzione e senza Elimina.

## Criteri verificabili
- P8-1: test del server: «ogni giorno alle 09:15 Europe/Rome» calcola la prossima esecuzione giusta anche nel giorno del cambio d'ora.
- P8-2: test che «Crea» resta spento finché titolo e istruzioni sono vuoti.
- P8-3: test che «Esegui ora» parte una volta sola anche con due clic veloci.
- P8-4: i workflow a grafo di oggi si aprono ancora dalla stessa pagina.
- P8-5: Esc nel modulo chiede conferma solo se ci sono campi scritti.
