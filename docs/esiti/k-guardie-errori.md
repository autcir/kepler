# Esito: k-guardie-errori (6/12/2026)

Base: `origin/main` a `e5db811` (PR #18 già fusa). Ramo `lavoro/k-guardie-errori`. Modello: Sonnet, nessun sottoagente.

**Non ho lanciato `tsc`, `vitest`, `bun` né nessuna compilazione**: questa macchina è il nodo del cliente e l'hai chiesto tu. Tutti i test sono scritti ma mai visti passare. L'unica cosa eseguita qui:

- `node` sui casi dei test dei moduli puri (`proofLogJudge`, `modelCheck`, `readyProof`, `baseCompare`, `publishDiff`, `wakeups`), con gli stessi dati dei test: tutti i casi hanno dato il risultato atteso;
- `node` su `scripts/commandGuard.mjs` con i comandi dei test di G-HOTSPOT, G-DATI-CLIENTI, C14 e G-SERVER, e il hook vero con `--customer-node` (uscita 2 con il flag, 0 senza).

La tabella completa delle classi di errore è in `docs/ERRORI-IN-CONTROLLI-2026-12-06.md`.

## Differenze dal mandato

- **Prove in locale:** il mandato diceva di lanciare `tsc` e `vitest` sul PC. Il tuo messaggio dice di non farlo, perché la macchina è il nodo del cliente. Ho seguito il messaggio.
- **Base della PR:** il mandato diceva `lavoro/kepler-systemone`. Il tuo messaggio dice `main`, e la PR #18 è già fusa: base `main`.
- **Regola del repo contro il mandato:** `AGENTS.md` lascia push e PR al revisore; il mandato e il messaggio chiedono di spingere ogni commit e aprire la PR. Ho seguito il mandato.
- **Identità git:** la macchina non ha `user.name` e `user.email`. Ho usato, con variabili d'ambiente e senza toccare la configurazione, l'identità già presente nella storia del repo (`autcir`).
- **Non toccati:** `routeTable.ts`, `repoRules.ts` e i loro test (nessuna modifica).

## Cosa è stato fatto

| Controllo | Commit | Cosa fa | File principali |
|---|---|---|---|
| G-PROVA-VERDE | `1a0f086` | Una prova è verde solo se il registro ha `Finished`, `N passed` o `Test Files` e nessun `command not found`. La prova di base diventa clippy | `guards/proofLogJudge.ts`, `integrations/remoteProof.ts` |
| G-MODELLO | `40120f1` | Il passo ricorda il modello scelto; il monitor lo confronta con il pannello e dopo 3 minuti senza conferma ferma il pannello | `guards/modelCheck.ts`, `herdrLiveMonitor.ts`, `planDispatch.ts` |
| G-TETTI | `e28b20f` | Uso vero letto prima di ogni lancio Claude: tetto 85% (si ferma a 80%), 2 Sonnet, nessun sottoagente, nessuna sessione senza lettura sul nodo del cliente | `guards/usageCaps.ts`, `launchPolicy.ts`, `planDispatch.ts` |
| G-SESSIONI | `5257090` | Sessioni vive contate a Herdr ogni 5 minuti; avviso per pannelli invisibili, fantasma, finiti ancora aperti, fermi da 20 minuti | `guards/sessionCensus.ts`, `herdrLiveMonitor.ts` |
| G-HOTSPOT | `f747936` | `scp`, `rsync`, `sftp`, `rclone`, `pg_dump`, `pg_restore` bloccati se `ip route get 1.1.1.1` passa da un hotspot | `scripts/commandGuard.mjs` |
| G-DATI-CLIENTI | `e720322` | Sul nodo del cliente un client SQL stampa solo conteggi, impronte e id; `cat`, `head`, `tail`, `less`, `sed`, `source` su file di segreti bloccati | `scripts/commandGuard.mjs`, `protectedGuardConfig.ts` |
| G-PRONTO-FILE | `86d0a87` | Passo con commit in revisione se i test dei file toccati non sono verdi; rotta nuova senza strumento e riga dei ruoli non è pronta | `guards/readyProof.ts`, `guards/readyGate.ts` |
| G-BASE | `0bac177` | Un rosso si confronta con la stessa prova sulla base: rosso anche lì = ambiente | `guards/baseCompare.ts`, `remoteProof.ts` |
| G-PUBBLICA | `5206b68` | «Applica» un ramo vuole la lista dei file e la sua impronta; `checkPublish` ferma una bozza che toglie un campo pubblicato | `guards/publishDiff.ts`, `herdrRouter.ts`, `MissionControlView.tsx` |
| G-SVEGLIA | `c0f0faf` | Un orario scritto in una risposta del Brain crea una sveglia; un passo in corso senza pannello vivo è un avviso | `guards/wakeups.ts`, `llmStream.ts`, `herdrLiveMonitor.ts` |
| G-SERVER | `928faa9`, `de72dac` | `nginx`, `systemctl` e `service` con `reload`, `restart`, `stop` bloccati | `scripts/commandGuard.mjs` |

## Comandi da lanciare sul PC

```
nice -n 10 ./node_modules/.bin/tsc --noEmit -p tsconfig.node.json
nice -n 10 ./node_modules/.bin/tsc --noEmit -p tsconfig.web.json
nice -n 10 ./node_modules/.bin/vitest run \
  src/server/guards/ \
  src/server/integrations/remoteProof.test.ts src/server/integrations/herdrLiveMonitor.test.ts \
  src/server/integrations/stepStallWatch.test.ts src/server/integrations/protectedGuardConfig.test.ts \
  src/server/integrations/machineLoad.test.ts src/server/brain/launchPolicy.test.ts \
  src/server/brain/planExecute.test.ts scripts/commandGuard.test.ts
```

Poi il giro intero (`bun run test`), da confrontare con la stessa prova su `e5db811`. Per la parte del pannello:
`docs/PROVA-DAL-VIVO.md`.

## Punti da guardare (cose che non ho potuto verificare)

- **Mai compilato.** Possibili correzioni da `tsc`, soprattutto: i cast di `modelCheck.ts`, `llmStream.ts` (campo `wakeups` sulla sessione), `herdrRouter.ts` (`req.body?.confirmChanges`), `MissionControlView.tsx` (il `window.confirm`).
- **Il file dell'uso Claude non esiste ancora.** G-TETTI legge `~/.cache/er0s-porta/uso-claude.json` (o `KEPLER_USAGE_FILE`) con `account`, `weekPct`, `fiveHourPct`, `updatedAt`. Va scritto da er0s. Sul nodo del cliente imposta `KEPLER_CUSTOMER_NODE=1`: **senza il file nessuna sessione Claude parte**, ed è voluto. Sul PC del titolare senza il file non cambia nulla. `vitest.config.ts` punta `KEPLER_USAGE_FILE` a un file che non c'è, così i test non dipendono dal consumo vero.
- **G-PROVA-VERDE è severo.** Una prova `cargo fmt --check` o `tsc --noEmit` da sola non stampa niente e ora resta «da rivedere». Per questo la prova di base è clippy e il prompt dice al pannello di aggiungere clippy o un test. Se il runner `prova-soliso.sh` può stampare una riga di fine, il giudice la accetterebbe volentieri: va deciso in er0s.
- **G-PRONTO-FILE legge i nomi dei file di test dal terminale o dal registro.** Il reporter di vitest deve stampare le righe `✓ file.test.ts`; con un altro reporter nessun test risulta verde e i passi vanno in revisione. Il test fatto per essere sicuri è `readyProof.test.ts` («reads the green files from a vitest log»).
- **G-MODELLO riconosce il modello da quello che il pannello stampa** (famiglia Claude, nome del modello OpenCode). Se un'interfaccia cambia il testo, dopo 3 minuti il pannello è fermato: meglio un falso allarme che un modello sbagliato in silenzio. I testi di prova sono scritti da me, non copiati da un pannello vero.
- **G-HOTSPOT non blocca se `ip` non risponde.** Riconosce la rete `172.20.10.x` e `192.168.43.x` (iOS e Android) e le schede USB (`enp…u<n>`, `usb0`, `rndis`, `wwan`, `ppp`). Un altro modo di fare hotspot passa.
- **G-DATI-CLIENTI guarda la riga del comando.** Una query letta da un file o da stdin è bloccata (il filtro non può leggerla); un interprete (`python`, `node`) che apre il database non si vede: il confine vero resta l'utente separato.
- **G-PUBBLICA è collegato solo ad «applica».** `checkPublish` (campo per campo) non ha ancora nessun chiamante: Kepler non pubblica siti, lo fanno gli strumenti di er0s.
- **Le 11 classi del prodotto e metà di quelle del coordinatore sono «fuori da Kepler».** Sono controlli di er0s (hook `Stop`, `rilascia.sh`, `servizi-sani.sh`, codice Rust). La tabella dice per ognuna file e test da scrivere; non li ho scritti, perché il mandato dice di non toccare altro che Kepler.
- **Il numero di volte (N) delle righe T1-T10** è mio dove la fonte non ha un numero: è il conto degli incidenti nominati nel mandato.

## Registro

PR: #20 (https://github.com/autcir/kepler/pull/20), base `main`.

```
SPINTO 1a0f086 G-PROVA-VERDE
SPINTO 40120f1 G-MODELLO
SPINTO e28b20f G-TETTI
SPINTO 5257090 G-SESSIONI
SPINTO f747936 G-HOTSPOT
SPINTO e720322 G-DATI-CLIENTI
SPINTO 86d0a87 G-PRONTO-FILE
SPINTO 0bac177 G-BASE
SPINTO 5206b68 G-PUBBLICA
SPINTO c0f0faf G-SVEGLIA
SPINTO 928faa9 G-SERVER (corretto in de72dac)
```
