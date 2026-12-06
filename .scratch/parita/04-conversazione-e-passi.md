# Ondata 4: conversazione e passi piegati

## Obiettivo
Una conversazione lunga si legge in fretta: ogni turno dell'agente si piega in una riga «Ha lavorato per 14 min · 5 su 5 passi» che si apre sui gruppi di passi; sotto il turno c'è il riquadro «N file cambiati +X -Y» con il pulsante Revisione. La persona scrive in una bolla a destra. Gli errori del fornitore hanno una riga uniforme. Un messaggio scritto mentre l'agente lavora va in coda.

## File da toccare
- `src/renderer/src/command-center/components/ThreadView.tsx` (ex `AntigravityThreadView.tsx`)
- `src/shared/agents.ts` (riusa la funzione di `:381` per il testo della durata, tradotto)
- `src/shared/agentView.ts` (solo se serve il raggruppamento dei passi)
- `src/renderer/src/command-center/commandCenter.css`
- un file nuovo di test accanto a `ThreadView.tsx`

## Cosa fare
1. Colonna del testo larga al massimo 750 px, paragrafi 14/24, titoli 16/24, codice in linea su bianco 4% con raggio 4.
2. Turno dell'agente senza riquadro. Messaggio della persona in una bolla con raggio 20, allineata a destra, con ora, copia e «riprova» sotto.
3. Riga piegata: «Ha lavorato per {durata}» più, se ci sono passi del piano, «{fatti} su {totale} passi». Aperta mostra i passi raggruppati per tipo: «Ha esplorato file», «Ha lanciato comandi», «Ha modificato file», più i lavori in background. Apertura e chiusura in 200 ms.
4. Riquadro dei file cambiati in fondo al turno, con verde e rosso dei conteggi e il pulsante «Revisione» che apre la scheda dell'ondata 6.
5. Riga di errore del fornitore: testo spento, messaggio, ora di ripristino se c'è, identificativo copiabile. Una per l'agente e una per ogni sottoagente.
6. Coda: se l'agente lavora, il messaggio nuovo compare come «in coda» sopra il compositore, con «Manda subito» e «Togli».

## Criteri verificabili
- P4-1: test con un turno di prova di 12 passi: piegato mostra una riga sola, aperto mostra i gruppi.
- P4-2: test che la durata 860 s diventa «Ha lavorato per 14 min».
- P4-3: test che un messaggio mandato durante un turno attivo finisce nella coda e parte alla fine del turno.
- P4-4: a 1440x900 la colonna del testo è larga al massimo 750 px.
- P4-5: lettore di schermo: la riga piegata è un pulsante con `aria-expanded`.
