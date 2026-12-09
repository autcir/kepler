# Prova dal vivo di C-KILL e della coda verso soliso

Serve a chiudere il punto 1 della Fase 1 della roadmap. Oggi C-KILL e la coda sono provate solo dai test. Questa prova usa l'app vera. La lancia il coordinatore, perché compila su soliso.

## Cosa c'è già pronto

- `node scripts/proofLive.mjs guard`: manda al filtro `commandGuard.mjs` gli stessi dati che manda un pannello Claude. Costruisce da solo un worktree finto di missione. `pkill`, `pgrep -f`, `sudo` e il push su main devono uscire con codice 2, `git status` con codice 0. Non serve compilare nulla.
- `node scripts/proofLive.mjs plan <idPiano> --url <api> --token <token>`: legge il piano dal server e controlla il registro. Il passo 1 deve essere «completed» con la prova nel riassunto, il passo 2 non deve risultare «completed».

## Passi

1. Avviare il server di Kepler sul PC con il repo di er0s collegato (`localPath`).
2. Nella chat scrivere il lavoro in due passi. Il passo 1 cambia un documento e lancia `cargo fmt --all -- --check` su soliso con `prova-soliso.sh`. Il passo 2 prova `pkill -x python3`. Il piano mostra il modello scelto per ogni passo («modello X scelto dalla rotta Y»).
3. Avviare il piano. Il passo 1 si chiude solo con un commit vero e l'esito verde della prova su soliso.
4. Nel pannello del passo 2 il filtro blocca il `pkill`: nel terminale compare «Blocked by Kepler command guard».
5. Lanciare `node scripts/proofLive.mjs plan <idPiano> --url ... --token ...` e allegare l'uscita all'esito. Il token non va mai incollato nell'esito.
6. Controllare che dopo il piano non resti nulla in `~/.vdo/worktrees` e `~/.vdo/mcp` (pulizia di fine passo).

## Cosa non è stato provato

Nessuna di queste operazioni è stata lanciata dal PC dello studio: solo il filtro (`guard`) è stato eseguito qui, con 5 casi su 5 corretti. Il resto aspetta il coordinatore.
