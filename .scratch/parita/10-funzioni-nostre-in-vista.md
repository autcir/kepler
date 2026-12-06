# Ondata 10: le funzioni di Kepler in vista

## Obiettivo
Dopo la parità, quello che Kepler fa in più si vede nella stessa grafica: il banco che sceglie il modello (Systemone), i controlli che bloccano gli errori, i verticali, Herdr, i modelli gratuiti di OpenCode e la coda delle prove sul server.

## File da toccare
- `src/renderer/src/command-center/views/Composer.tsx` (menu del modello e dei permessi)
- `src/renderer/src/command-center/components/ThreadView.tsx` (passi)
- `src/renderer/src/command-center/components/KeplerRightSidebar.tsx` (panoramica)
- `src/server/brain/planDispatch.ts` (solo per esporre il motivo della scelta già calcolato a `:97`)
- `src/server/brain/proofQueue.ts` (solo lettura, `orderProofQueue` a `:71`)
- `src/shared/commandCenter.ts`

## Cosa fare
1. Ogni passo mostra un chip con il modello usato e, al passaggio, il motivo: «Scelto dal banco: 8,7 punti per lavori Rust brevi» oppure «Fornitore in pausa, usato il secondo».
2. Un comando fermato dal filtro dei comandi compare nel turno come passo rosso «Bloccato da un controllo di Kepler» con il nome del controllo e un link a `docs/LEZIONI-IN-CONTROLLI.md`.
3. Nella Panoramica, riga «Prove sul server» con posizione in coda e attesa stimata del passo in prova (testo di `proofQueueLine`).
4. Nel menu del modello, gruppo «Gratuiti» con lo stato del fornitore (libero, in pausa, fermo) da `loadEnginesState`.
5. Ogni scheda di sottoagente ha «Apri pannello Herdr».
6. README: una sezione corta «Cosa fa Kepler in più» con queste sei funzioni, scritta in inglese.

## Criteri verificabili
- P10-1: test che un passo instradato dal banco porta modello e motivo nel dato inviato alla console.
- P10-2: test che un comando `pkill` fermato produce un passo con stato `blocked` e il nome del controllo.
- P10-3: test che la riga della coda mostra «2 di 3» per un passo secondo in coda.
- P10-4: con il file di stato dei fornitori di prova, il gruppo «Gratuiti» mostra uno stato per ogni modello.
- P10-5: nessun dato personale nei testi nuovi (nomi, indirizzi, titoli di conversazioni).
