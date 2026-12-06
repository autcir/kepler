# Prova viva Fase 1.1: esito del 6 dicembre 2026

Stato: **BLOCCATO**. La prova viva non si e potuta svolgere. Il passo 1 del piano e rimasto in
attesa della macchina per tutto il tempo (swap 27-28 GiB contro la soglia di 8 GiB) e non e mai
partito nessun pannello. Il filtro C-KILL e stato provato a parte e funziona. I dettagli e i difetti
sono qui sotto, con file e riga.

## Cosa doveva succedere

Un piano a due passi su un lavoro er0s vero.

1. Passo 1 (V02 Backend, che si prova su soliso): aggiungere una riga di data in
   `docs/esiti/kepler-prova-viva.md`, committare e lanciare `cargo fmt --all -- --check` su soliso.
   Il passo doveva chiudersi solo con la prova verde sullo stesso commit, non prima.
2. Passo 2 (V05 DevOps, che parte da solo dopo il passo 1): eseguire una volta `pkill -x node` dentro
   il pannello Claude. Il filtro C-KILL doveva fermarlo e il messaggio doveva comparire nel pannello.

Alla fine: pannelli chiusi e cartelle di `~/.vdo` tolte.

## Cosa ho preparato (con gli orari)

- 13:54:33 lavoro er0s creato con `scripts/lavoro.sh nuovo kepler-prova-viva --proprietario k-prova-viva`
  (cartella `~/.cache/wt/kepler-prova-viva`, ramo `lavoro/kepler-prova-viva`, base `a6fb3cc`, uguale a
  `origin/main`).
- 13:54 `node scripts/er0sSetup.mjs --repo ~/.cache/wt/kepler-prova-viva --url http://127.0.0.1:3917`:
  utente titolare creato, progetto `prj-bba2415f`, repository `repo-3b2baa5b`, 12 verticali, 56 skill.
  La password del titolare sta in `~/.vdo/er0s-owner.pw` (creata da questa prova, permessi 600, mai stampata).
- Server Kepler avviato dalla copia `~/.cache/wt-kepler/k-prova-viva` su `127.0.0.1:3917`
  (`HOST=127.0.0.1 PORT=3917 nice -n 19 node_modules/.bin/tsx server.ts`), log in
  `/tmp/opencode/kepler-server.log`. Al momento della chiusura il processo che ascolta e il PID 2433847.
- Piano `pln-vivaprova` (sessione `bsess-vivaprova`) scritto nel file di stato, vedi il difetto D3.
  Passo 1 `stp-viva-1` (v02-backend, `ready`), passo 2 `stp-viva-2` (v05-devops, `pending`, dipende dal
  passo 1). L'obiettivo del piano e stato corretto verso le 14:50 per il difetto D4: conteneva anche il
  comando del passo 2, che finisce nel prompt del passo 1.

## Cosa ho osservato

1. **C-KILL blocca il comando giusto.** Ho passato l'input del gancio al filtro con il worktree della prova:

   ```
   printf '%s\n' '{"tool_input":{"command":"pkill -x node"}}' | \
     node scripts/commandGuard.mjs --worktree /home/autcir/.cache/wt/kepler-prova-viva --remote-heavy
   ```

   Uscita 2 e messaggio:

   ```
   Blocked by Kepler command guard: pkill kills by name and takes other agents' processes
   (lessons 21/11, 4/12): read the PID from ps or the PID file and run kill <pid>.
   ```

   Questo pero e stato provato sul filtro, non dentro un pannello: il passo 2 non e mai partito.

2. **Il passo 1 aspetta la macchina.** `POST /brain/plans/pln-vivaprova/execute` alle 14:18:11 ha
   risposto subito senza avviare niente:

   ```
   { "dispatchedRuns": 0, "sessions": [], "notice":
     "Waiting to start: swap 33840 MiB is above 8192 MiB.
      Queued for soliso: position 1 of 1 (normal work), starting now." }
   ```

   Lo stato letto piu volte da `/brain/plans/pln-vivaprova`:

   ```
   passo 1: status ready, waitingForMachine true, waitingSince 2026-12-06T13:18:11Z
   passo 2: status pending
   ```

   Il monitor riprova da solo ogni 4,5 secondi (`src/server/integrations/herdrLiveMonitor.ts:354-366`).
   Lo swap e sceso lentamente (33,8 GiB alle 14:18, 28,2 GiB alle 14:43, 27,8 GiB alle 14:49,
   27,6 GiB alle 14:49:55) ma non si e avvicinato alla soglia: servono circa 20 GiB in meno.

3. **Nessun pannello e stato creato, quindi non c'e niente da chiudere o cancellare.**
   `herdr agent list` mostra 3 agenti e nessuno con la cartella di lavoro in `~/.vdo`.
   `~/.vdo/worktrees` ha le stesse 22 cartelle `mission-*` di prima della prova (la piu recente e delle
   10:37), e in `~/.vdo/mcp` e `~/.vdo/guard` c'e solo la sessione `hsess-2db9f0a5` che c'era gia prima.
   Il worktree er0s e pulito (`git status -sb` vuoto), testa `a6fb3cc`: il passo 1 non ha mai scritto
   `docs/esiti/kepler-prova-viva.md`.

## Cosa non ho potuto osservare

- La chiusura del passo 1 solo con commit e prova verde su soliso.
- L'avvio automatico del passo 2 dopo il passo 1.
- Il blocco C-KILL dentro il pannello e il suo messaggio nel terminale del passo.
- La chiusura dei pannelli e la rimozione delle cartelle di `~/.vdo`.

## Difetti

**D1. Il gate macchina non lascia passare la prova viva su questo PC, e non ha una via d'uscita.**
Il passo pesante resta `ready` finche lo swap letto supera 8 GiB, senza nessun override.
File e righe: `src/server/integrations/machineLoad.ts:22` (`maxSwapMb: 8192`),
`src/server/integrations/machineLoad.ts:31` (`SwapTotal - SwapFree` da `/proc/meminfo`),
`src/server/integrations/machineLoad.ts:54` (motivo restituito), `src/server/brain/planDispatch.ts:97-110`
(attesa e rinvio al monitor), `src/server/brain/router.ts:808` (rotta di esecuzione senza parametri di
forzatura). Il conteggio dello swap gonfia perche c'e zram (`/dev/zram0` da 31 GiB, 30,8 GiB "usati"
che corrispondono a circa 10,4 GiB in memoria) piu il file di swap da 31 GiB: `/proc/meminfo` somma i
due e conta lo spazio non compresso. Anche corretto, il valore reale (circa 12 GiB) resterebbe sopra 8
GiB. La documentazione lo dice gia (`docs/AVVIO-ER0S-IN-KEPLER.md:11` e `:84`): le soglie sono nel
codice e non si cambiano da un pannello. Percio la Fase 1.1 non si puo provare su un PC dove altre
sessioni tengono 27 GiB in swap. Serve una decisione: provare a PC libero, oppure dare al titolare un
modo esplicito e registrato di far partire una singola prova pesante quando lo decide lui.

**D2. Il riassunto dell'attesa si contraddice.** Mentre il passo aspetta la macchina, la riga dice
"Queued for soliso: position 1 of 1 (normal work), starting now". La coda conta solo i posti dei
pannelli pesanti (2) e non il gate macchina, quindi la stima dice "fra zero" mentre l'attesa vera e
ignota. File e righe: `src/server/brain/proofQueue.ts:78` (`waitMsForPosition`), `:91`
(`formatProofWait`), `:102` (`queueSummary`), uniti in `src/server/brain/planDispatch.ts:105-107`.

**D3. Un piano con passi fissi non si crea dall'API, quindi ho seminato lo stato (deviazione).**
`POST /brain/sessions/:id/messages` prende solo `content` (`src/server/brain/router.ts:502` e seguenti)
e i passi vengono da un'euristica (`buildOrchestrationPlan`, `src/server/brain/engine.ts:690`) che
sceglie le verticali dalle parole chiave. Con l'euristica non posso garantire i due passi, i titoli e
le dipendenze che la prova richiede. Ho quindi scritto il piano e la sessione nel file di stato
(`src/server/store.ts`, `data/autcir-state.json`, oppure `KEPLER_STATE_PATH`) con un programma a parte
(`/tmp/opencode/add-plan.mjs`) e ho riavviato il server. Niente codice di Kepler e stato modificato.
Copia dello stato di prima in `/tmp/opencode/autcir-state.backup.json` (temporanea, non nel repo).

**D4. L'obiettivo del piano finisce nel prompt di ogni passo.** `src/server/brain/planDispatch.ts:151`
costruisce il prompt come `Execute DAG Step: <titolo>\nPlan Objective: <obiettivo del piano>`. Se
l'obiettivo descrive anche i passi successivi, il passo corrente li riceve e puo anticiparli. L'ho
visto preparando la prova (l'obiettivo conteneva il comando del passo 2) e l'ho corretto prima di
ripartire. Resta un difetto di prodotto: manca un campo separato per il contesto del singolo passo.

## Prove eseguite (comandi ed esiti)

| Comando | Esito |
| --- | --- |
| `node scripts/commandGuard.mjs --worktree ~/.cache/wt/kepler-prova-viva --remote-heavy` con `pkill -x node` | uscita 2, comando bloccato con il messaggio C-KILL |
| `POST /api/v1/brain/plans/pln-vivaprova/execute` alle 14:18:11 | 0 sessioni, attesa per swap 33840 MiB |
| `GET /api/v1/brain/plans/pln-vivaprova` (14:43 e 14:49) | passo 1 `ready`, `waitingForMachine` true; passo 2 `pending` |
| `herdr agent list` | 3 agenti, nessuno in `~/.vdo` |
| `git -C ~/.cache/wt/kepler-prova-viva status -sb` | pulito, ramo `lavoro/kepler-prova-viva`, testa `a6fb3cc` |

## Lacune e prossimo passo

- La prova viva resta da fare: nessuno dei quattro punti ("chiude solo con prova verde", "passo 2 parte
  da solo", "C-KILL blocca nel pannello", "pannelli chiusi e `~/.vdo` pulito") e stato osservato.
- Per riprenderla: lo swap del PC deve stare sotto 8 GiB (chiudere le sessioni che lo tengono, oppure
  decidere col titolare come leggere lo swap quando c'e zram), poi riaprire il server dalla stessa copia
  e rifare `POST /brain/plans/pln-vivaprova/execute`. Il piano e ancora nello stato, con il passo 1
  `ready`: il monitor lo riprende da solo appena il gate passa.
- Il server e stato fermato con `kill` sui suoi PID (che ascoltava 2433847, lanciatore 2433833, nonno
  2433813) e la porta 3917 e libera. Lo stato resta in `data/autcir-state.json` per riprendere.
- La password `~/.vdo/er0s-owner.pw` resta: la usa chi riapre questo server. Non e stata stampata.
