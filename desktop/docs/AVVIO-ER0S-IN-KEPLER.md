# Kepler per er0s: avvio e prova del 4 dicembre 2026

## Verdetto

**Sì, con limiti.** Da domani Kepler può far girare un piano di passi su er0s, con un agente Claude per ogni passo, e segnare il passo finito solo dopo un commit vero. Va bene per lavori di documenti e per piccole modifiche già chiare. Non è ancora pronto per lavori lunghi di codice senza qualcuno che guarda.

Limiti, in ordine di peso:

1. Un passo vale «fatto» quando c'è un commit nel suo worktree. Kepler non legge l'esito dei test: un commit con test rossi passa. La revisione a freddo resta un passo del piano (vertical «code review», su Opus).
2. I pane Claude hanno permessi stretti: modifiche ai file, `git status`, `git diff`, `git add`, `git commit`, `git log`, e `ls`, `cat`, `head` sui mount `~/mcp`. Qualunque altro comando si ferma e chiede conferma. Nessuno script è pre-approvato: `scripts/pesante.sh` sta nel worktree e l'agente può riscriverlo; `prova-soliso.sh` lo approva solo il filtro (limite 4).
3. Per i verticali Rust e Postgres (backend, database, QA) i comandi pesanti passano da soliso, una prova alla volta e solo da una lista fissa (vedi «Coda pesante verso soliso»). Sul PC Kepler aspetta se il carico supera 16, il disco 80%, lo swap 8 GiB o se già girano 2 pane pesanti. Le soglie sono nel codice (`machineLoad.ts`), non si cambiano da un pane.
4. Ogni comando Bash di un pane Claude passa dal filtro C-KILL (`scripts/commandGuard.mjs`, controllo 1). Il filtro protegge dagli errori già successi e, dopo la revisione a freddo del 6/12, anche dagli aggiramenti trovati (`docs/esiti/k-revisione-sicurezza-2026-12-06.md`). Non è una gabbia: un programma in python3 o node scritto dall'agente passa. Il confine vero resta il worktree e un utente Unix separato per gli agenti.
5. Kepler fa i worktree dei passi in `~/.vdo/worktrees/mission-*/repo` e i rami `kepler/*` dentro il repo di er0s. Non li cancella a fine lavoro e non spinge niente. La consegna a GitHub (ramo `lavoro/<nome>`, PR, coda) resta a mano di chi coordina.
6. Il passo successivo parte dal monitor, che legge Herdr ogni 4,5 secondi. Se Kepler si riavvia a metà, un passo in corso non si riprende da solo (serve il pulsante «Reconcile»).
7. Fuori da Kepler: l'hook di avvio di Claude (`jcode: command not found`) scrive un errore in ogni pane. Non blocca, ma sporca il terminale.

## Cosa ho provato, con i numeri

Macchina: PC di Ciro, carico sotto 3 per tutta la prova, tutti i comandi con `nice -n 19 ionice -c3`, Vitest con 2 processi.

| Prova | Esito |
|---|---|
| Installazione dal lockfile (`bun install --frozen-lockfile`) | 608 pacchetti, 195 secondi. `pnpm` non è installato sul PC: il README lo cita, ma `bun.lock` basta. |
| `typecheck` (node e web) | 0 errori |
| Test, prima delle modifiche | 359 file: 244 passano, 115 cadono. 2669 test passano, 183 cadono, 1 saltato. 67 secondi. |
| Test, dopo le modifiche | 365 file: 250 passano, 115 cadono (gli stessi). 2689 test passano, 183 cadono, 1 saltato. 65 secondi. |
| `src/server` da solo | 23 file, 92 test, tutti verdi |
| Server web (`tsx server.ts`, porta 3917, solo 127.0.0.1) | parte in meno di 10 secondi |
| Interfaccia nel browser senza finestra (`chrome-autcir`) | si crea l'account del titolare e si apre la console. Console: 3 errori, tutti prima dell'accesso (2 × 401 di `auth/me`, 1 × 404 di `favicon.ico`). Dopo l'accesso: 0 errori in console, tutte le richieste dell'API a 200. |

I 115 file rossi sono tutti codice vecchio di Yoji e Convex: `renderer` 76, `convex` 22, `shared` 10, `scripts` 4, `main` 3. Non ne cade nessuno in `src/server`. La causa è la cartella `private/` che manca (`callName is not a function`). È il punto «pulizia legacy» della verifica.

### I due difetti gravi

- `closedLoop.ts`: il ciclo chiuso metteva «completed» a ogni passo pronto senza eseguirlo. Ora i passi restano come sono; solo se OpenHands accetta il lavoro passano a «running». Test: `src/server/autonomous/closedLoop.test.ts`.
- `brain/router.ts`: senza passi eleggibili rilanciava il primo passo, anche se già finito. Ora `selectEligibleSteps` (`brain/planDispatch.ts`) non ritorna niente e il passo finito non si tocca. Test: `src/server/brain/planExecute.test.ts` (rotta vera) e `planDispatch.test.ts`.

Entrambi i test sono caduti sul codice vecchio (`['completed','completed']` invece di `['ready','pending']`; `review_required` invece di `completed`) e passano sul nuovo.

### Il passo successivo parte da solo

Il corpo della rotta `execute` è stato spostato in `planDispatch.ts`. Il monitor Herdr lo richiama quando un passo finisce e i suoi dipendenti diventano pronti. Il passo si chiude solo se il worktree ha un commit dopo il punto di partenza (`hasCommitsSince`); le parole come «failed» nel terminale non decidono più (un hook rotto bastava a far fallire il passo). Prova vera: piano di 2 passi dipendenti.

### Prova vera con er0s

Repo registrato con `localPath` uguale al worktree `~/.cache/wt/prova-kepler` (creato con `scripts/lavoro.sh nuovo prova-kepler --proprietario kepler`, chiuso a fine prova). Pane Herdr con Claude.

| Passo | Modello | Commit | Segnato «completed» |
|---|---|---|---|
| Piano a 1 passo (documenti, `docs/esiti/prova-kepler.md`, una riga; lanciato prima della correzione MCP qui sotto) | Sonnet 5.5 | 22:45:22 | 22:45:27 (5 secondi dopo) |
| Piano a 2 passi, passo 1 (review) | Opus 5.5 | 22:46:55 | 22:47:01 (6 secondi dopo) |
| Piano a 2 passi, passo 2 (documentazione), partito da solo | Sonnet 5.5 | 22:47:13 | 22:47:19 (6 secondi dopo) |

Il passo 2 è partito 14 millisecondi dopo la chiusura del passo 1. Nessuno ha premuto niente. Ogni commit conteneva un solo file, una riga.

Due errori trovati e corretti durante la prova (nel codice, non a mano):

- Il CLI scelto per il vertical «documentazione» era Gemini, non Claude: il pane andava in timeout. Ora i 12 verticali sono legati a Claude Code (`scripts/er0sSetup.mjs`).
- Il pane di Claude si fermava su una finestra «2 nuovi server MCP trovati» (il `.mcp.json` che Kepler scriveva nel worktree). La prima correzione (approvare tutti i server del progetto) era insicura, perché l'agente poteva riscrivere il file. Ora Kepler scrive la configurazione MCP in `~/.vdo/mcp/<sessione>/mcp.json` (fuori dal worktree, solo il proprietario, impronta SHA-256 controllata prima dell'avvio) e avvia Claude con `--mcp-config <file> --strict-mcp-config`. Il `.mcp.json` nel worktree non si scrive più. Test: se nel comando compare `enableAllProjectMcpServers` il test cade.

### mcpfs

`~/.local/bin/mcpfs-er0s` esiste e `~/mcp/er0s` è montato. Da un pane aperto nel workspace creato da Kepler (stesso utente) `ls ~/mcp/er0s/tools` mostra 30 file e `er0s_skills_mie --help` risponde. Limite: ho provato da un pane shell nel workspace di Kepler, non dall'agente Claude. L'agente dovrebbe leggere la cartella con `ls`, che oggi non è tra i comandi ammessi (limite 2).

## Come è configurato per er0s

Avvio, una volta sola (ripetibile senza danni):

```sh
cd ~/Projects/kepler
bun install --frozen-lockfile
HOST=127.0.0.1 PORT=3917 nice -n 19 node_modules/.bin/tsx server.ts &
node scripts/er0sSetup.mjs --repo ~/.cache/wt/<worktree di er0s> --url http://127.0.0.1:3917
```

Lo script crea l'account del titolare (password casuale in `~/.vdo/er0s-owner.pw`, solo proprietario, mai stampata), il progetto `ER0S`, collega il repo e lega i 12 verticali a Claude Code.

- **Repo.** Sempre un worktree creato con `scripts/lavoro.sh nuovo <nome> --proprietario kepler`. Mai `~/Work/er0s_harness`.
- **Modelli.** `brain/launchPolicy.ts`: Sonnet per il codice, Opus per i verticali `v09-code-review` e `v04-security`. Un profilo può chiedere solo `sonnet`, `opus`, `haiku` o un nome completo `claude-sonnet|opus|haiku-…`; ogni altro nome (anche `default` o `best`, che la CLI risolve da sola) diventa Sonnet, e un verticale di revisione resta sempre su Opus. Le impostazioni del pane vengono solo dal file dell'utente e dal file protetto (`--setting-sources user`), mai dal `.claude/` del worktree. Codex e Gemini non sono usati.
- **Permessi del pane.** Modifica dei file nella cartella del passo, cinque comandi git, `ls`/`cat`/`head` sui mount `~/mcp`. Il resto chiede conferma, salvo la prova su soliso approvata dal filtro (sotto).
- **MCP.** Solo i server abilitati per l'agente, da un file protetto fuori dal worktree.
- **Filtro dei comandi (C-KILL).** Kepler scrive per ogni pane, fuori dal worktree (`~/.vdo/guard/<sessione>/`, cartella 0700, file in sola lettura, impronta controllata prima dell'avvio), il filtro e un `settings.json` con un hook `PreToolUse` su Bash; il pane parte con `--settings`. Se il filtro non si scrive o cambia, il pane non parte. Blocca, con un test per ogni regola (`scripts/commandGuard.test.ts`): `pkill`, `killall`, `pgrep -f`, `kill` senza PID numerico o letto da file; `rm -r` e glob fuori dal worktree o con variabili; `find -delete` fuori dal worktree; `sudo`, `su`, `ufw`, `iptables`, `nft`; il push verso main (anche da `HEAD`, con glob, `--all`, nudo da main); `git add -A`, `--all`, `.`; `git pull --rebase`; `commit.sh` in una pipe; in un pane di revisione (verticali `v04-security` e `v09-code-review`) anche `checkout`, `switch`, `reset`, `restore`, `stash`, `clean`, `rebase`, `merge`, `pull`; `ls`, `cat`, `head` sul mount `~/mcp` che escono dal mount. Guarda dentro `bash -c`, `eval`, `ssh`, `xargs`, `find -exec`, `alias`, `$(...)`, `<(...)` e backtick. Dal 6/12 rifiuta anche: un nome di comando costruito durante l'esecuzione (`$p`, `$(...)`, glob, graffe); una shell che legge il programma da una pipe, da `<<<` o da `<(...)`; le redirezioni fuori dal worktree, da `/tmp` e da `/dev/null`; le chiavi git pericolose con `-c` o `git config` (alias, `core.fsmonitor`, push del remoto), le variabili `GIT_*` salvo `GIT_INDEX_FILE`, `--git-dir`, un `.git` spostato dentro il worktree, `git commit -a`, `git add -u`, `--output` fuori dal worktree. Uno script lanciato con `bash`, `sh`, `source` o `./x.sh` viene letto, e dentro valgono gli errori letterali (pkill, sudo, push su main, `git add -A`). Non copre: programmi in altri linguaggi, strumenti non elencati.
- **Coda pesante verso soliso.** Nei verticali `v02-backend`, `v06-database`, `v07-qa` il filtro rifiuta sul PC `cargo`, `rustc`, `tsc`, `eslint`, `vitest`, `bun test`, `scripts/gate.sh`, `test-db.sh` e `pesante.sh`. L'agente lancia la prova con `~/.cache/er0s-coda/prova-soliso.sh <worktree> HEAD <etichetta> -- <comando>`, da solo sulla riga (niente pipe, redirezioni, `;`, `&&`). Il filtro accetta e approva da solo solo: percorso esatto dello script in `~/.cache/er0s-coda`, checkout dentro il worktree (solo `A-Za-z0-9_./~-`), nessun metacarattere shell prima di ` -- `, revisione `HEAD` o hash, e uno di questi comandi: `cargo fmt --all -- --check`, `cargo clippy --locked [-p <crate>] -- -D warnings`, `scripts/test-db.sh [--locked] -p <crate> [--test <nome>]`, e, tra apici singoli perché `&&` arrivi a soliso e non giri sul PC, `'cd ui && ./node_modules/.bin/tsc --noEmit'`, `'cd ui && ./node_modules/.bin/eslint src/'`, `'cd ui && bun test [percorso]'`. Tutto il resto è rifiutato, compreso un `..` nel percorso. Il passo si chiude solo con un commit **e** una prova verde sullo stesso commit: Kepler legge `~/.cache/er0s-coda/turno-soliso.md` (riga `prova <etichetta> fine <sha8>, uscita 0`) e il log in `~/.cache/prova-soliso/<etichetta>-<sha12>/out.log`, che deve nominare la revisione intera. Prova rossa: passo `failed`; prova assente o log che non corrisponde: `review_required`. L'esito è scritto nel riassunto del passo.
- **Attesa della macchina.** Prima di avviare un pane pesante Kepler legge carico, disco e swap (`machineLoad.ts`). Sopra soglia il passo resta `ready` con il motivo nel riassunto e il monitor lo riprova da solo ogni 4,5 secondi.
- **Consegna.** Il commit sta nel ramo `kepler/...` del worktree del passo. Per portarlo in er0s: ramo `lavoro/<nome>`, PR e coda, come da `AGENTS.md` di er0s.

## I passi rimasti, in ordine

Partono dai 10 controlli di `LEZIONI-IN-CONTROLLI.md`. I passi 1 e 2 dell'«ordine dei lavori» di quel file (difetti e avanzamento) sono fatti in questa PR.

1. **Fatti: C-KILL** (controllo 1) e **C-CODA-PESANTE, C-CARICO, C-DISCO** (controllo 3) per i verticali Rust e Postgres. Restano la cancellazione del `target` dopo il commit e le soglie per i pane che compilano sul PC fuori da questi verticali.
2. **Elenco comandi per gli altri verticali** (console Next, video). Oggi solo backend, database e QA hanno comandi di prova; gli altri si fermano al primo comando non ammesso.
3. **Coda con ordine.** `prova-soliso.sh` usa due `flock` senza ordine: con altri agenti in coda una prova può aspettare molti minuti. Serve una coda con ordine di arrivo, lato er0s.
4. **C-INDICE-PRIVATO, C-WORKTREE, C-HEAD-COMPILA** (controllo 2). I worktree dei passi in `~/.cache/wt` con `lavoro.sh`, pulizia di `~/.vdo/worktrees` e `~/.vdo/mcp` a fine passo, HEAD estratto e compilato dopo il commit.
5. **C-GATE-SHA, C-TEST-CRATE, C-UNO-ALLA-VOLTA** (controlli 4 e 5) nel profilo Rust e Postgres: un passo non passa a «pronto» se `fmt` o i test dei crate toccati sono rossi.
6. **C-SVEGLIA e C-VISTA-SESSIONI** (controllo 6): Herdr con il socket, `machine reconnect`, `reconcile` all'avvio, avviso se un passo non si muove.
7. **C-CERCA, C-DECISIONI, C-MEMORIA-REPO** (controllo 7): memoria di er0s letta all'avvio del passo.
8. **C-SEGRETI-PUSH, C-SEGRETI-STAMPA, C-STAMPA-DATI** e la chiave del vault nel demone (controllo 8).
9. **C-POST-RILASCIO, C-MISURE, C-CONFRONTO-DOMINIO** (controllo 9) e **C-UNO-ALLA-VOLTA, C-DISCO-NODO, C-COMANDO-RILASCIO** (controllo 10).
10. Pulizia dei 115 file di test legacy (`convex/`, `src/renderer`), poi OIDC, 2FA e provider.
