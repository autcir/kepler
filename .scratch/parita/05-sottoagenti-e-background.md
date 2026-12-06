# Ondata 5: sottoagenti e lavori in background nella conversazione

## Obiettivo
I sottoagenti di un piano e i lavori in background si vedono dentro la conversazione che li ha avviati, come in Antigravity: un riquadro «Panoramica» a destra con Revisione, File, Terminale, Plugin, poi «Sottoagenti N» e «Lavori in background N». Ogni sottoagente si apre in una scheda con il suo compositore e il suo verticale. La griglia del Playground resta come vista di tutti i pannelli.

## File da toccare
- `src/renderer/src/command-center/components/KeplerRightSidebar.tsx`
- `src/renderer/src/command-center/views/MissionControlView.tsx` (solo per riusare i dati della griglia, `:3116`)
- `src/renderer/src/command-center/apiClient.ts`
- `src/server/autonomous/herdrRouter.ts` (una rotta in lettura per i sottoagenti di una missione)
- `src/shared/commandCenter.ts` (tipi)
- `src/renderer/src/command-center/commandCenter.css`

## Cosa fare
1. Riquadro Panoramica largo 318 px, raggio 12, righe da 44 px con icona 16. Le sezioni Sottoagenti e Lavori in background si piegano; mostrano 4 righe e poi «Vedi tutti».
2. Ogni sottoagente è un passo del piano (`OrchestrationStep`) con il suo pannello Herdr. Riga: stato (in corso, fatto, fermo, errore), nome del verticale, titolo del passo.
3. Clic su un sottoagente: scheda nel pannello con il suo flusso, il suo compositore («Scrivi al sottoagente») e il chip del verticale. Il messaggio va al pannello Herdr di quel passo con le funzioni che già esistono.
4. Clic su un lavoro in background: scheda «Uscita del lavoro» con il comando in alto, l'uscita con numeri di riga e il pulsante copia.
5. La pagina «+» del pannello: barra «Cerca o scrivi un indirizzo», poi Revisione, Apri file, Terminale, Browser, Domanda a lato, Plugin, poi gli ultimi sottoagenti e gli ultimi lavori. Qui finiscono anche Live Caps, Models, Mandates e Daemon.
6. «Vista piena» allarga la scheda su tutta la finestra.

## Criteri verificabili
- P5-1: test del server: la rotta restituisce i passi di una missione con stato e pannello, e un utente senza permesso di lettura riceve 403.
- P5-2: con un piano di prova a 3 passi la Panoramica mostra «Sottoagenti 3».
- P5-3: un messaggio scritto nella scheda di un sottoagente arriva al suo pannello (test con Herdr finto).
- P5-4: ogni voce che stava nelle tre file di schede di oggi è raggiungibile dalla pagina «+». Elenco nell'esito.
- P5-5: a 390x844 il pannello diventa un foglio dal basso.
