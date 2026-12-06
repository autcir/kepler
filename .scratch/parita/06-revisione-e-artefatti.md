# Ondata 6: revisione per turno e artefatti

## Obiettivo
La revisione di un turno si apre in una scheda: in alto il turno scelto, poi un file alla volta con nome, cartella, conteggi e diff in linea con numeri di riga. Le righe uguali si raccolgono in «+N righe». C'è la ricerca nel diff e un pulsante «Push» con un menu (crea ramo e PR, solo push). Accetta e rifiuta per hunk restano. Gli artefatti (piano, attività, prove) si aprono come documenti con commenti in linea.

## File da toccare
- `src/renderer/src/command-center/components/ThreadView.tsx` (solo l'apertura della scheda)
- un componente nuovo `src/renderer/src/command-center/components/TurnReview.tsx`
- `src/renderer/src/command-center/views/AgentManagerInspector.tsx`
- `src/renderer/src/command-center/apiClient.ts`
- `src/renderer/src/command-center/commandCenter.css`

## Cosa fare
1. Diff: riga tolta su rosso 12%, riga aggiunta su verde 16%, numeri di riga in tono spento, carattere mono 12,6/20 come il codice in linea.
2. «+N righe» espande le righe nascoste un blocco alla volta.
3. Accetta e rifiuta per hunk riusano `applyDiffHunk` di oggi (`ThreadView.tsx`, ex `:400`).
4. «Push»: menu con «Push e apri PR» e «Solo push». Usa il flusso PR che esiste in Brain → Review (vedi README, sezione «Edit and run a local workspace»). Mai push su `main`: il pulsante è spento se il ramo è `main`.
5. Commento su una riga del diff o su un paragrafo dell'artefatto: il commento va al piano come oggi (`src/server/autonomous/herdrRouter.ts:1192`).
6. Artefatti: intestazione su una riga, versione «v1 di 1», copia e scarica a destra.

## Criteri verificabili
- P6-1: test che un diff con 40 righe uguali mostra «+40 righe» e le espande.
- P6-2: test che il pulsante Push è spento sul ramo `main`.
- P6-3: test che un commento su una riga arriva al piano con il file e la riga.
- P6-4: la ricerca nel diff evidenzia e scorre al risultato con Invio.
- P6-5: nessuna funzione di revisione di oggi sparisce (elenco nell'esito).
