# Gli errori del mese in controlli di Kepler (6/12/2026)

Base: `main` a `e5db811`. Ramo `lavoro/k-guardie-errori`.

Fonti: `errori-ripetuti-2026-12-06.md` (29 classi: C1-C18 del coordinatore, P1-P11 del prodotto), le 91 lezioni di `docs/LEZIONI-IN-CONTROLLI.md`, `CLAUDE.md` e `REGOLE-FARE-NON-FARE.md` del titolare, e i dieci errori del 6/12 (T1-T10) che non erano ancora scritti da nessuna parte.

**Nessuna prova è stata lanciata su questo PC** (è il nodo del cliente): né `tsc`, né `vitest`, né `bun`. I test sono scritti ma mai visti passare. Il comando per provarli è in `docs/esiti/k-guardie-errori.md`. Sulle parti pure ho solo eseguito a mano, con `node`, gli stessi casi dei test (vedi l'esito).

## Come leggere

- **fatto ora**: il controllo è in questo ramo, con il suo test. Se blocca da solo o se avvisa lo dice la colonna «controllo».
- **c'era già**: c'è in `main`, con file e test.
- **fuori da Kepler**: è un controllo del repo er0s o dei server, e la riga dice dove va scritto.
- **non si può**: con il motivo.
- «N» è il numero di volte contate nella tabella delle fonti.

## Tabella 1: i dieci errori del 6/12 (T1-T10)

| id | cosa è successo | N | controllo in Kepler | file | test | stato |
|---|---|---|---|---|---|---|
| T1 | Bozza del sito pubblicata senza confronto con la versione pubblicata: sparito il logo | 1 | **G-PUBBLICA**. Una bozza che toglie un campo della versione pubblicata non esce se quel campo non è confermato. «Applica» un ramo vuole la lista dei file che cambiano (con i cancellati in evidenza) e la sua impronta: senza, risponde 409 | `src/server/guards/publishDiff.ts`, `missionWorktree.ts` (`previewMissionApply`), `autonomous/herdrRouter.ts` (`/apply`, `/apply-preview`), `MissionControlView.tsx` | `publishDiff.test.ts` | fatto ora. Limite: Kepler non pubblica siti; `checkPublish` è pronto per gli strumenti che pubblicano ma nessuno lo chiama ancora (lo chiama solo la regola di «applica») |
| T2 | Quindici agenti con lo stesso `name`: la sessione è partita su un altro modello, senza errore | 1 | **G-MODELLO**. Il passo ricorda il modello scelto. Il monitor legge il pannello e lo confronta. Se dopo 3 minuti il pannello non mostra il modello scelto, ferma il pannello e manda il passo in revisione | `guards/modelCheck.ts`, `herdrLiveMonitor.ts` (`verifyLaunchedModel`), `planDispatch.ts`, `shared/commandCenter.ts` | `modelCheck.test.ts` | fatto ora |
| T3 | Prova «verde» dal solo codice di uscita: grep vuoto e `bunx` non trovato davano 0 | 2 | **G-PROVA-VERDE**. Verde solo con `Finished`, `N passed`, `Test Files` e senza `command not found`. La prova di base ora è clippy, non `fmt`, perché `fmt` e `tsc` non stampano nulla quando passano | `guards/proofLogJudge.ts`, `integrations/remoteProof.ts` | `proofLogJudge.test.ts`, `remoteProof.test.ts` | fatto ora. Effetto da sapere: una prova `fmt` o `tsc` da sola resta «da rivedere» finché il registro non ha una riga di riepilogo |
| T4 | Sessioni chiuse nel pannello vive nel servizio; sessioni finite mai chiuse | 2 | **G-SESSIONI**. Ogni 5 minuti i pannelli vivi si contano a Herdr (la fonte) e si confrontano con la lista di Kepler: pannelli che nessuno vede, sessioni fantasma, sessioni finite con il pannello ancora vivo. Una sessione viva senza un file toccato da 20 minuti diventa un avviso | `guards/sessionCensus.ts`, `herdrLiveMonitor.ts` (`warnSessionCensus`) | `sessionCensus.test.ts` | fatto ora. Resta fuori: le sessioni dentro `opencode serve` (si contano nel suo database: `oc-interrompi`, `oc-chiudi-finiti` in er0s) |
| T5 | Troppe sessioni sul Claude di un cliente: finestra di 5 ore al 92% | 1 | **G-TETTI**. Prima di ogni lancio Claude si legge l'uso vero: mai oltre 85% della settimana e delle 5 ore (si ferma a 80%), al massimo 2 sessioni Sonnet, solo Sonnet, nessun sottoagente (`--disallowedTools Task Agent`), nessun lancio senza una lettura di meno di 15 minuti | `guards/usageCaps.ts`, `brain/launchPolicy.ts`, `brain/planDispatch.ts`, `vitest.config.ts` | `usageCaps.test.ts`, `launchPolicy.test.ts` | fatto ora. **Da sapere:** il file `~/.cache/er0s-porta/uso-claude.json` (o `KEPLER_USAGE_FILE`) lo deve scrivere er0s con `account`, `weekPct`, `fiveHourPct`, `updatedAt`. Sul nodo del cliente si imposta `KEPLER_CUSTOMER_NODE=1`: senza lettura, nessuna sessione parte |
| T6 | Ripristino da 3,7 GB lanciato dal PC in hotspot: 1,8 GB di dati del telefono | 1 | **G-HOTSPOT**. `scp`, `rsync`, `sftp`, `rclone`, `pg_dump`, `pg_restore` leggono `ip route get 1.1.1.1` e si bloccano se la strada è un hotspot (rete del telefono o scheda USB) | `scripts/commandGuard.mjs` | `scripts/commandGuard.test.ts` (G-HOTSPOT) | fatto ora. Se `ip` non risponde il comando passa (non si blocca per un sospetto) |
| T7 | Quindici nomi di file di un cliente stampati a terminale | 2 | **G-DATI-CLIENTI**. Sul nodo del cliente un client SQL stampa solo `count`, `left(md5(...),6)`, somme e identificativi; un `select name` o un client senza query sulla riga è bloccato | `scripts/commandGuard.mjs` (`--customer-node`), `protectedGuardConfig.ts`, `planDispatch.ts` | `commandGuard.test.ts` (G-DATI-CLIENTI) | fatto ora |
| T8 | Rami «pronti» senza le prove dei file toccati; rotte nuove senza strumento né riga dei ruoli | 3 | **G-PRONTO-FILE**. Un passo con commit va in revisione se i test accanto ai file toccati non si vedono verdi nel pannello o nel registro; una rotta nuova senza strumento MCP e senza riga in `route_roles.tsv` non è pronta | `guards/readyProof.ts`, `guards/readyGate.ts`, `remoteProof.ts`, `herdrLiveMonitor.ts` | `readyProof.test.ts`, `remoteProof.test.ts` | fatto ora. Il nome del file dei ruoli e le cartelle delle rotte sono quelli di er0s (`route_roles.tsv`, `routes/`, `mcp/`): in un altro repo si passano altri segni |
| T9 | Prove di un'altra macchina prese per buone: 182 rosse anche sulla base | 1 | **G-BASE**. Un rosso si confronta con la stessa prova sulla base (etichetta `<etichetta>-base`). Rosso anche sulla base = «ambiente»: il passo non è «fallito» e non è verde, va in revisione. Senza la prova sulla base il rosso resta del ramo | `guards/baseCompare.ts`, `remoteProof.ts` (`compareProofWithBase`) | `baseCompare.test.ts`, `remoteProof.test.ts` | fatto ora |
| T10 | Orari annunciati senza sveglia; lavoro delegato senza chi lo guarda | 11 | **G-SVEGLIA**. Un orario scritto in una risposta del Brain («alle 03:30», «tra 20 minuti») crea una sveglia al salvataggio del messaggio; allo scadere il titolare riceve un avviso, una volta. Un passo «in corso» senza pannello vivo e senza esecuzione collegata è un avviso | `guards/wakeups.ts`, `brain/llmStream.ts`, `herdrLiveMonitor.ts` (`raiseWakeups`) | `wakeups.test.ts`; il confine dei 15 minuti dei passi fermi c'era già (`stepStallWatch.test.ts`) | fatto ora |

## Tabella 2: le 18 classi del coordinatore (C1-C18)

| id | cosa è successo, in una frase | N | controllo in Kepler | file | test | stato |
|---|---|---|---|---|---|---|
| C1 | «Fatto» o «pronto» detto senza prova | 15 | Per i passi di Kepler: G-PROVA-VERDE, G-PRONTO-FILE, G-BASE (T3, T8, T9). Il collaudo delle pagine con le righe vere e il blocco della parola «pronto» sono di er0s | vedi T3, T8, T9 | vedi T3, T8, T9 | fatto ora per i passi di Kepler. **Fuori da Kepler** per `collaudo-dati.mjs` e l'hook `Stop`: vanno in er0s (`scripts/`, `~/.claude/settings.json`) |
| C2 | Controllo cieco: si guardano solo `--failed`, servizi e test | 7 | In Kepler solo il conteggio delle sessioni (T4). Il resto (riavvii `NRestarts`, `df` dei nodi, 5xx di nginx, giri `skipped`) è del timer dei servizi | — | — | fuori da Kepler: `scripts/servizi-sani.sh controlla` di er0s |
| C3 | Disco o carico pieni (PC e soliso) | 12 | Un pannello pesante aspetta se il carico è sopra 16, il disco sopra 80%, lo swap sopra 8 GB o ci sono già 2 pannelli pesanti | `src/server/integrations/machineLoad.ts` (`machineWaitReason`), `planDispatch.ts` | `machineLoad.test.ts` | c'era già. Il controllo del gate e del backup del nodo sono fuori da Kepler: `gate.sh`, `rilascia.sh`, `rilascio-preflight.sh` di er0s |
| C4 | Rilasci o giri lanciati insieme | 7 | Una sola coda delle prove pesanti, il rilascio passa avanti agli altri | `src/server/brain/proofQueue.ts` | `proofQueue.test.ts` | c'era già. Il blocco rilascio contro rilascio è `rilascio-blocco.sh` di er0s |
| C5 | Il rilascio cade per una precondizione o lascia `main` indietro | 9 | — | — | — | fuori da Kepler: `rilascia.sh` di er0s (fine con `merge --ff-only`, `sccache --stop-server`, comando per nodo) |
| C6 | Prove a pezzi: un ramo «pronto» cade nel giro | 13 | G-PRONTO-FILE (le prove dei file toccati), G-PROVA-VERDE (la prova ha lavorato davvero), G-BASE (il rosso è del ramo o dell'ambiente) | vedi T3, T8, T9 | vedi T3, T8, T9 | fatto ora. Le prove del giro intero in er0s (`coda.sh approva`) restano fuori da Kepler |
| C7 | Lavoro perso con un comando distruttivo | 7 | `rm -r`, `find -delete`, glob fuori dal worktree, `git add -A`, `git commit -a`, `git pull --rebase`, push su main, `sudo` | `scripts/commandGuard.mjs` | `scripts/commandGuard.test.ts` («rm and find outside the worktree», «git rules», «root and firewall tools») | c'era già. Per gli agenti che non sono Claude vale solo l'utente Unix separato (decisioni 0034 e 0038 di er0s): fuori da Kepler |
| C8 | `pkill`, `pgrep -f`, `killall` per nome | 7 | `pkill` e `killall` sempre bloccati, `pgrep -f` bloccato, `kill` solo con un PID | `scripts/commandGuard.mjs` | `scripts/commandGuard.test.ts` («kill by name») | c'era già |
| C9 | Più sessioni sugli stessi file; ri-fusione di un ramo annullato | 14 | Kepler dà un worktree e un ramo a ogni passo e blocca `checkout`, `switch`, `reset` nel pannello di un revisore | `missionWorktree.ts`, `scripts/commandGuard.mjs` | `missionWorktree.test.ts`, `commandGuard.test.ts` («git rules») | c'era già per il worktree e il revisore. La ri-fusione di un annullamento è di `coda.py` di er0s: fuori da Kepler |
| C10 | Promesse e scadenze non sorvegliate; agenti fermi che nessuno guarda | 11 | G-SVEGLIA (T10) e G-SESSIONI (T4); il passo fermo da 15 minuti c'era già | `guards/wakeups.ts`, `herdrLiveMonitor.ts` | `wakeups.test.ts`, `stepStallWatch.test.ts` | fatto ora. Le promesse scritte nella chat del coordinatore Claude (non nel Brain di Kepler) vogliono l'hook `Stop` di er0s: fuori da Kepler |
| C11 | Sottoagenti Claude per codice; modello sbagliato; abbonamento consumato | 6 | Tabella dei modelli (Opus solo giudice, Sonnet scrive, mai Fable) già in `selectClaudeModel`; ora anche nessun sottoagente sull'abbonamento del cliente e il modello letto dal pannello (T2, T5) | `brain/launchPolicy.ts`, `guards/usageCaps.ts`, `guards/modelCheck.ts` | `launchPolicy.test.ts`, `usageCaps.test.ts`, `modelCheck.test.ts` | fatto ora per i pannelli di Kepler. L'hook su `Agent` della sessione del coordinatore è fuori da Kepler (`~/.claude/settings.json`) |
| C12 | Chiedere al titolare ciò che abbiamo già | 8 | Ogni passo parte con l'elenco dei posti già cercati (`OWNER_RULES.md`). Il controllo che rifiuta una domanda senza la ricerca fatta riguarda i messaggi del coordinatore Claude | `integrations/repoRules.ts` | `repoRules.test.ts` | fuori da Kepler: `scripts/cerca-dato.sh` e l'hook `Stop` di er0s. Kepler non vede la chat del coordinatore Claude, quindi non può fermarla |
| C13 | Messaggi al titolare in inglese o pieni di gergo | 3 | — | — | — | fuori da Kepler: hook `Stop` di er0s (`gergo.txt`). Stesso motivo di C12 |
| C14 | Segreti o dati personali stampati o committati | 7 | Il pannello non può leggere intero un file `.env`, `*.pass`, `credenziali*`, `secrets*`, chiave o `.pem` (`cat`, `head`, `tail`, `less`, `sed`, `source`); `grep -c` e `cut -d= -f1` passano. Sui nodi dei clienti solo conteggi (T7) | `scripts/commandGuard.mjs` | `commandGuard.test.ts` («C14: secrets files…», «G-DATI-CLIENTI») | fatto ora. gitleaks ai commit e ai push è di er0s (`.githooks`) e di `ci.yml` |
| C15 | Grafica e siti senza misura: solo 390 e 1440, nessun «c'era / c'è» | 7 | — | — | — | fuori da Kepler: `ui/e2e` di er0s con le 11 misure. In Kepler il confronto «c'era / c'è» prima di applicare è T1 |
| C16 | Conti e fatti scritti a memoria nei documenti | 4 | — | — | — | fuori da Kepler: `er0s-stato` controlla gli importi con il listino |
| C17 | Comandi su un server senza prova a secco | 4 | `ufw`, `iptables`, `nft`, `sudo` bloccati; ora anche `nginx` e `systemctl`/`service` con `reload`, `restart`, `stop` (anche dentro `ssh`); restano `nginx -t` e `systemctl status` | `scripts/commandGuard.mjs` | `commandGuard.test.ts` («root and firewall tools», «G-SERVER») | fatto ora |
| C18 | Stati e decisioni dati solo in chat, non nel backoffice er0s | 2 | — | — | — | fuori da Kepler: hook `Stop` e `er0s-stato` di er0s |

## Tabella 3: le 11 classi del prodotto (P1-P11)

Sono errori degli agenti di er0s sui nodi dei clienti (Rust e Postgres), non del coordinatore e non dei passi di Kepler. Il controllo va scritto nel repo er0s, con il suo test; qui sotto dice dove.

| id | cosa è successo | N | controllo in Kepler | file in er0s | test in er0s | stato |
|---|---|---|---|---|---|---|
| P1 | Lavoro ripetuto identico (721 estrazioni, 321 compiti, 235 giri) | 11 | — | indice unico parziale sugli stati aperti di compiti, bozze, approvazioni e voci del Brain; `ia.rs:593`; controllo notturno `repeat-watch` | tre giri uguali, una riga | fuori da Kepler |
| P2 | Approvato e mai eseguito (285 su 285) | 5 | — | `giardiniere.rs`, `record_archive.rs`: ogni `approved` arriva a `consumed_at` o `failed` entro 15 minuti | test sul database | fuori da Kepler |
| P3 | Promesse della chat senza azione, «fatto» falso | 5 | — | risposta della chat: un verbo di promessa solo con l'id di un oggetto creato | test di contratto della chat | fuori da Kepler |
| P4 | Sì dati contro il parere del giudice e delle verifiche | 2 | — | pubblicazione con voto sotto 8,5 non si approva con un clic | test sul database | fuori da Kepler |
| P5 | Giri che falliscono in silenzio | 5 | — | `cto_plan.rs:12-13` (`plan` testo o elenco); avviso per un compito `in_progress` con ultimo giro in errore | test di contratto | fuori da Kepler |
| P6 | Funzione accesa che non gira mai | 6 | — | battito: ogni automazione `enabled` ha un giro negli ultimi 2 periodi | test del battito | fuori da Kepler |
| P7 | Due pagine, due risposte | 4 | — | una funzione sola per ogni cifra mostrata in più pagine | test di contratto per coppia di pagine | fuori da Kepler |
| P8 | Dati di prova, vecchi o di altre organizzazioni mostrati | 5 | — | `is_test=true` sulle righe del collaudo; nodo senza pacchetto holding senza la parola «holding» | test sul nodo | fuori da Kepler |
| P9 | Corse nei trigger e nel registro di sicurezza | 2 nodi | — | `0012_audit_chain.sql`: il numero di riga si prende dopo il lucchetto; `er0s_audit_verify` nel collaudo | 50 scritture in parallelo e verifica della catena | fuori da Kepler |
| P10 | Rumore che nasconde il segnale | 4 | — | log uguali al massimo 1 al minuto; mail di servizio nel riepilogo; chiavi revocate nascoste | test del log | fuori da Kepler |
| P11 | Passi a mano al cliente | 3 | — | ogni collegamento diventa «pronto» dopo il consenso OAuth, senza un secondo passo | test di contratto per collegamento | fuori da Kepler |

## Le 91 lezioni di `docs/LEZIONI-IN-CONTROLLI.md`

Le lezioni L01-L91 sono già una tabella con i controlli C-*. Questo giro ha chiuso, per intero o in parte, questi codici:

| codice C-* | lezioni | controllo di questo giro | stato |
|---|---|---|---|
| C-KILL (regole kill, rm, sudo, ufw, git) | L04, L19, L21, L23, L36, L45, L65, L79, L89 | `commandGuard.mjs` | c'era già; nginx e systemctl fatti ora (G-SERVER) |
| C-SEGRETI-STAMPA, C-STAMPA-DATI | L34, L73 | G-DATI-CLIENTI | fatto ora |
| C-CARICO, C-DISCO, C-CODA-PESANTE | L26, L28, L44, L54, L61 | `machineLoad.ts` | c'era già |
| C-SVEGLIA, C-VISTA-SESSIONI | L05, L12 | G-SVEGLIA, G-SESSIONI | fatto ora |
| C-MODELLI | L03, L71 | G-MODELLO (modello letto dal pannello) e G-TETTI | fatto ora |
| C-TEST-CRATE, C-GATE-SHA | L13, L16, L31, L32 | G-PRONTO-FILE, G-PROVA-VERDE, G-BASE | fatto ora per i passi di Kepler; le prove del giro di er0s restano fuori da Kepler |
| C-CONFRONTO-DOMINIO, C-DIFF-LAB | L09, L51 | G-PUBBLICA | fatto ora per «applica» un ramo |
| C-CERCA, C-DECISIONI, C-LINGUA | L01, L08, L20, L25, L49 | — | fuori da Kepler (vedi C12 e C13) |
| le altre | — | — | restano come in `LEZIONI-IN-CONTROLLI.md`: nessuna è stata cancellata |

## Conti

- Classi coperte da una riga: 10 (T) + 18 (C) + 11 (P) = **39**.
- **fatto ora**: T1-T10 (10 righe), e C1, C6, C10, C11, C14, C17 in tutto o in parte per Kepler.
- **c'era già**: C3, C4, C7, C8, C9 (la parte di Kepler).
- **fuori da Kepler**: C2, C5, C12, C13, C15, C16, C18 e tutte le P1-P11; più la parte er0s di C1, C3, C4, C7, C9, C10, C11.
- **non si può**: nessuna classe. L'unico limite vero è che Kepler non vede la chat del coordinatore Claude (C12, C13, C18): lì serve un hook `Stop` nella sessione, non un codice di Kepler.
