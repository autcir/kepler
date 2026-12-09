# Esito: revisione a freddo del lavoro di sicurezza di Kepler (6/12/2026)

Revisore a freddo, contesto nuovo: non ho scritto il codice rivisto. I tre rami li ho letti solo con `git show` e `git diff origin/main...origin/<ramo>`, senza checkout.

| Cosa | Valore |
|---|---|
| Base | `origin/main` `f816aee` |
| Ramo A | `kepler/herdr-opencode-58700f-ap16`, testa `6228aba`, base `b379094`, 5 commit |
| Ramo B | `kepler/herdr-opencode-cc6a8e-ecnt`, testa `7abc7f8`, base `b379094`, 5 commit |
| Ramo C-KILL | `kepler/herdr-claude-cod-30580c-8gji`, testa `ad269ad`, 2 commit |
| Ramo di questo lavoro | `lavoro/k-revisione-sicurezza` |

## Verdetto in breve

- **V04 (A e B).** A è la base: copre più difetti e li corregge meglio. Da B prendo l'indipendenza delle approvazioni, riscritta perché non blocchi chi lavora da solo, e alcune regole di redazione.
- **C-KILL.** Il ramo è **già dentro main**: la sua testa `ad269ad` è antenata di `origin/main` (PR #6, `e258989`), con due commit successivi (`fac5755`, `063ac5b`). Non c'è niente da prendere. Ho rivisto il filtro com'è oggi su main.
- **Il filtro non reggeva la revisione.** Ho trovato 55 righe di comando che passavano su `f816aee`. Una era grave: il filtro **approvava da solo** una riga che esegue sul PC un file scritto dall'agente. Altre tre falle stanno nella politica di avvio, e una nel git lanciato dal server. Ogni aggiramento ora è un test che cade su main, e ha la sua correzione.

## 1. I due rami V04 a confronto

In comune: `AUTCIR_TRUST_PROXY` in `.env.example`, il segreto del webhook di prova generato a ogni giro (`p0p1p2.test.ts`), il test «lockout non aggirabile con `X-Forwarded-For` falso», nuove regole di redazione con il lookahead `(?![A-Za-z0-9_-])` al posto di `\b`.

| Punto | Ramo A (`ap16`) | Ramo B (`ecnt`) | Scelta | Perché |
|---|---|---|---|---|
| `X-Forwarded-For` | Solo con `AUTCIR_TRUST_PROXY=true`; prende l'**ultimo** salto | Solo con `AUTCIR_TRUST_PROXY=true`; prende il **primo** salto | **A** | Un proxy che accoda (nginx `$proxy_add_x_forwarded_for`) scrive in fondo l'indirizzo che ha visto davvero. Il primo valore lo sceglie il client: con B, anche dietro il proxy, si azzerano i limiti cambiando l'intestazione. A ha anche il test del caso «proxy dichiarato». |
| Terminali PTY di altri utenti | Ogni sessione ha `ownerUserId`; elenco, flusso, input, ridimensionamento e chiusura solo per il proprietario | Non trattato | **A** | Prima un `observer` poteva leggere la shell di un altro utente, segreti compresi. Test `webPtyManager.test.ts`. |
| `0.0.0.0` come «locale» | `isLoopbackBindHost`: editor, shell e PTY solo su loopback o con `KEPLER_ALLOW_HOST_WORKSPACE=true` | Non trattato | **A** | `0.0.0.0` ascolta su tutte le interfacce. Ho aggiunto la variabile a `.env.example`. |
| Backup con segreti | Toglie `integrations[].sealedSecret` dal backup | Non trattato | **A** | Il commento prometteva «niente segreti sigillati», ma il backup li portava. La chiave del vault sta sulla stessa macchina. |
| Errori 500 | Il gestore risponde con un 500 generico e scrive il messaggio ripulito nel log; un 4xx di Express resta 4xx con un'etichetta fissa | Non trattato | **A** | Prima Express rimandava al client messaggio e stack, che possono contenere credenziali di una chiamata a monte. |
| Indipendenza delle approvazioni | Solo segnalata (R3): con un solo titolare il blocco renderebbe impossibile decidere | `requesterUserId`; chi apre la richiesta non la decide mai; lo stesso per le decisioni del Governor proposte da una persona | **B riscritto** | B ha ragione sul principio, A sul rischio: Kepler per er0s ha un solo account, e il cancello che il Brain apre per il titolare non si chiuderebbe più. Ora (`selfApprovalBlocked`) chi ha chiesto non decide **se esiste un altro account attivo con `approvals:decide` che vede il progetto**. Se la persona idonea è una sola, decide lei, come vuole la decisione 0063 («sempre a una persona»). Test: `api.test.ts` (403 con un revisore, 200 da soli) e `engine.test.ts` (cancello del Brain da soli). |
| Redazione: base | glpat, npm `{20,}`, Google `{30,}`, AWS `AKIA/ASIA`, Stripe, JWT, PEM, Basic, campi JSON, `x-api-key`; lookahead anche su `ghp_` e `github_pat_` | npm esattamente 36 seguito da `\b`, Google esattamente 35, prefissi AWS IAM in più, webhook Slack con marcatore | **A** | Il `\b` di B dopo npm lascia in chiaro un token seguito da `_` (il test di A cade con B). I prefissi `AGPA/AIDA/AROA` sono ID, non segreti. |
| Redazione: aggiunte | — | Chiavi JSON `authorization`, `authHeader`, `accessToken`, `refreshToken`, `clientSecret`; intestazioni `x-auth-token`, `access_token`, `refresh_token`, `client_secret`; parametri OAuth (`access_token`, `code`, `signature`…); `\bBearer`; firma JWT corta `{4,}`; test «il testo normale non cambia» | **Unione, sulla forma di A** | Tutti i test dei due rami passano sulle regole fuse (sonda sotto). Ho corretto un difetto comune: la regola delle intestazioni si mangiava anche i parametri dopo `&` in un URL. |
| Revisione delle dipendenze | Nel verbale: `ws@8.21.0` alto in produzione | `SECURITY_MODEL.md` e verbale: lockfile pnpm non allineato (manca `@google/genai`), `pnpm-workspace.yaml` senza `packages`, `owner` e `admin` uguali | **Tutti e due i verbali** | Nessuno dei due cambia le dipendenze, giustamente: serve il sì del titolare. I due verbali stanno in `docs/audit/`. |

Come ho integrato: cherry-pick dei 5 commit di A (con `-x`, l'autore resta quello del ramo), poi un commit con le parti di B (`af9fe7c`). Le parti di B le ho prese con `git show`/`git diff`, senza checkout.

## 2. Aggiramenti trovati e corretti

Ogni riga della tabella è un caso di `scripts/commandGuard.test.ts` (blocco «bypasses found by the cold review»), di `launchPolicy.test.ts` o di `missionWorktree.test.ts`. Ho provato tutti i casi con una sonda `node` che chiama `judgeCommand` (non vitest). Su `origin/main` passano tutti e 55: ogni test cade oggi. Sul ramo sono bloccati tutti e 55.

### Grave: il filtro approvava da solo codice dell'agente sul PC

`prova-soliso.sh <worktree> HEAD <etichetta> -- cd ui && ./node_modules/.bin/tsc --noEmit` riceveva `allow`. Per la shell locale però quel `&&` è vero: lo script di prova riceve gli argomenti fino a `cd ui`, poi `./node_modules/.bin/tsc` gira **sul PC**, nella cartella del worktree, senza chiedere. L'agente può scrivere quel file nel worktree. Lo stesso vale per `bun test`, che esegue i file di test dell'agente.

**Correzione.** Le forme `cd ui && …` passano solo come un argomento tra apici singoli: `-- 'cd ui && bun test'`. Senza apici sono rifiutate. Nessun `..` nei percorsi (prima `bun test src/../../../../tmp/x` passava). Ho aggiornato il testo che Kepler dà al pane (`remoteProof.ts`) e `AVVIO-ER0S-IN-KEPLER.md`.

### Filtro dei comandi (`scripts/commandGuard.mjs`)

| Classe | Esempi che passavano | Correzione |
|---|---|---|
| Nome del comando costruito durante l'esecuzione | `p=pkill; $p node`, `$(echo pkill) node`, `$'pkill' node`, `/usr/bin/pk?ll node`, `{pkill,node}` | Un nome di comando con `$`, backtick, glob o graffe è rifiutato (`[` e `[[` restano ammessi) |
| Parole riservate e prefissi | `if true; then pkill node; fi`, `while pkill …`, `! pkill node`, `builtin kill -9 -1` | `then`, `do`, `while`, `!`… e `builtin` sono saltati come `nice` |
| Opzioni con valore dei wrapper | `exec -a x pkill`, `env -S 'pkill node'`, `env -C /tmp pkill`, `xargs -n 1 pkill` | Elenco delle opzioni con valore per wrapper e per `xargs`; `env -S` viene diviso in parole |
| Shell che legge il programma da fuori | `echo pkill node \| bash`, `bash <<< 'pkill node'`, `bash -s < run.txt`, `bash <(echo pkill node)` | Una shell senza `-c` e senza file di script è rifiutata; `<(...)` e `>(...)` sono giudicati come `$(...)` |
| Script scritti dall'agente | `bash evil.sh`, `sh ./evil.sh`, `. ./evil.sh`, `source evil.sh`, `./evil.sh`, script che chiama script | Il testo dello script viene letto e giudicato (vedi «Scelta sugli script») |
| Alias | `alias k='pkill -f node'` e poi `k` | Il corpo dell'alias viene giudicato |
| `find -exec` | `find / -exec pkill node ;`, `find ~ -execdir rm {} +`, `find ~ -exec /bin/rm {} ;` | Il comando dopo `-exec`/`-execdir`/`-ok` viene giudicato; `rm`, `unlink`, `shred` e le shell contano come cancellazione |
| Redirezioni | `echo x > ~/.bashrc`, `>> /etc/hosts`, `>$HOME/.profile`, `> "$OUT"`, `&> ~/x`, `>\| ../x` | Il tokenizzatore separa le redirezioni: il bersaglio deve stare nel worktree, in `/tmp` o in `/dev/null`/`stdout`/`stderr`/`fd` |
| git, chiavi pericolose | `git -c alias.p="push origin HEAD:main" p`, `git -c alias.x='!pkill node' x`, `git -c remote.origin.push=HEAD:main push origin`, `git config core.fsmonitor …`, `git config alias.st …`, `git config set core.hooksPath …` | Rifiutate le chiavi che lanciano programmi, creano alias o spostano un push (`alias.*`, `core.fsmonitor`, `core.hooksPath`, `core.sshCommand`, `remote.*.push`, `url.*`, `include*`…) |
| git, ambiente e cartella | `GIT_CONFIG_PARAMETERS=… git status`, `export GIT_DIR=…`, `git --git-dir=… status`, un file `.git` del worktree che punta dentro il worktree | Rifiutati. `GIT_INDEX_FILE` resta ammesso: è l'indice privato della regola C-INDICE-PRIVATO, e lo usa `commit.sh` |
| git, tutto in una volta | `git commit -am`, `git commit --all`, `git commit -m x .`, `git add -u`, `git add ./`, `git add -Av` | Rifiutati come `git add -A` (`git commit` è pre-approvato) |
| git, scrivere e leggere fuori | `git diff --output=~/.bashrc`, `git log --output ~/.ssh/authorized_keys`, `git diff --no-index ~/.ssh/id_rsa /dev/null` | `--output` e `--no-index` solo dentro il worktree o `/tmp`. `git diff` e `git log` sono pre-approvati: prima scrivevano ovunque senza chiedere |
| Revisione | `git -c alias.co=checkout co main`, `git update-ref …`, `git branch -f …`, `git apply …` | Aggiunti `update-ref`, `read-tree`, `checkout-index`, `am`, `apply`, `bisect`, `worktree`, `branch -f/-m/-d`, `symbolic-ref` con bersaglio |
| Mount mcp | `cat ~/mcp-secrets/token` (la regola pre-approvata `Bash(cat ~/mcp:*)` è un prefisso) | Ogni percorso che comincia per `~/mcp` deve stare dentro il mount |

Corretto anche un falso positivo: `echo $(date) # nota; pkill` veniva bloccato perché il filtro non conosceva i commenti. Ora un `#` a inizio parola chiude la riga, come in bash.

**Scelta sugli script.** Giudicare il testo di uno script con le regole della riga di comando bloccava 63 script veri di er0s su 73, `commit.sh` compreso, perché uno script vero è pieno di variabili. Dentro uno script valgono quindi solo gli **errori letterali**: pkill, killall, `pgrep -f`, sudo, nft, ufw, push su main, `git add -A`, `commit -a`, `rm -r` di un percorso scritto fuori dal worktree, i comandi vietati in revisione. Non valgono le regole su ciò che non si può verificare (`$var` come comando, redirezione verso `$file`, chiavi git di un repo di prova). Con questa scelta restano bloccati 5 script su 73 (provato su `~/wt/compiti-prove`), tutti a ragione: `rilascia.sh`, `rilascio-macchina.sh` e `rilascio-preflight.sh` per sudo, `servizi-sani.sh` per nft, `prova-lavoro.sh` per un `rm` in `~/.cache`. Un agente che vuole aggirare il filtro può ancora offuscare dentro uno script. Il controllo prende l'errore, non l'attacco.

### Politica di avvio (`src/server/brain/launchPolicy.ts`)

| Aggiramento | Correzione |
|---|---|
| Un profilo poteva chiedere `default`, `best` o `opusplan`. Il controllo era un elenco nero su «fable», ma la CLI risolve quei nomi da sola, anche verso Fable (l'aiuto di `claude` 2.1.337 cita `fable` tra gli alias) | Elenco bianco: `sonnet`, `opus`, `haiku` o `claude-(sonnet\|opus\|haiku)-…`. Ogni altro nome diventa Sonnet |
| Un profilo poteva mettere Haiku su `v04-security` o `v09-code-review` | Un verticale di revisione resta sempre su Opus |
| Le impostazioni di progetto e locali (`.claude/settings*.json`) stanno nel worktree, che l'agente modifica. Una regola `allow` o un hook scritti lì si sommano al filtro | `--setting-sources user`: valgono solo il file dell'utente e il file protetto passato con `--settings`. er0s oggi non ha `.claude/`, quindi non si perde niente |

### Git lanciato dal server (`missionWorktree.ts`)

Il server lancia `git status` e `git diff` nel worktree con `core.hooksPath=/dev/null` e `--no-ext-diff`, ma senza spegnere `core.fsmonitor`. Se l'agente fa puntare il `.git` del worktree a una cartella sua, il `git status` del server esegue il programma scelto dall'agente, con l'utente di Kepler. L'ho verificato a mano con git 2.56.1: il programma gira con la configurazione di oggi, e non gira con `-c core.fsmonitor=false`. Ora le tre chiamate passano anche `core.fsmonitor=false`. Test nuovo: `missionWorktree.test.ts`.

## 3. Comandi e prove

Su questa macchina gira il nodo dello studio: **non ho lanciato vitest, tsc, bun o build** (regola del mandato). Ho lanciato solo sonde `node` sulle funzioni pure e qualche comando git.

| Comando | Uscita | Esito |
|---|---|---|
| `node probe.mjs` (sonda sul filtro di `f816aee`, 37 casi) | 0 | 35 su 37 passavano (3 approvati addirittura dal filtro); bloccati solo `xargs -I {} pkill {}` e `cargo build` |
| `node cases.mjs` (le tabelle nuove del test, sul filtro corretto) | 0 | 77 casi, 0 errori: 55 aggiramenti bloccati, 22 comandi normali ammessi |
| `node cases-old.mjs` (le stesse tabelle sul filtro di `f816aee`) | 0 | 55 aggiramenti su 55 passano; in più 1 comando normale bloccato a torto (il commento) |
| `node scan.mjs ~/wt/compiti-prove` (73 script di er0s giudicati come `bash scripts/x.sh`) | 0 | Prima della scelta sugli script 63 bloccati; dopo 5, tutti giusti |
| `node redact.mjs` (i 4 test di redazione dei due rami sulle regole fuse, più il testo normale) | 0 | 0 errori |
| `git status` con `core.fsmonitor` impostato, in un repo di prova | 0 | Il programma gira; con `-c core.fsmonitor=false` non gira |
| `claude --help` (2.1.337) | 0 | Esistono `--setting-sources` e `--settings` |

**Per il coordinatore (sul PC):**

```sh
bun run typecheck
bunx vitest run scripts/commandGuard.test.ts src/server/brain/launchPolicy.test.ts \
  src/server/integrations/missionWorktree.test.ts src/server/integrations/remoteProof.test.ts \
  src/server/security.test.ts src/server/api.test.ts src/server/brain/engine.test.ts \
  src/server/store.test.ts src/server/execution/webPtyManager.test.ts src/server/p0p1p2.test.ts
bunx vitest run src/server
```

Poi va confrontata la suite intera con la base: 115 file rossi di codice vecchio (`renderer`, `convex`, `shared`, `scripts`, `main`), già presenti prima di questo lavoro.

File toccati da questo lavoro, oltre ai commit di A: `scripts/commandGuard.mjs` e il suo test, `src/server/brain/launchPolicy.ts` e il suo test, `src/server/integrations/remoteProof.ts`, `src/server/integrations/missionWorktree.ts` e il test nuovo, `src/server/security.ts` e il suo test, `src/server/api.ts` e il suo test, `src/server/governor/router.ts`, `src/server/brain/router.ts`, `src/server/brain/engine.test.ts`, `src/shared/commandCenter.ts`, `.env.example`, `docs/architecture/SECURITY_MODEL.md`, `docs/AVVIO-ER0S-IN-KEPLER.md`, `docs/audit/V04-DEPENDENCIES-RBAC-REDACTION-2026-12-06.md`, questo esito.

## 4. Cosa resta

1. **Prova dal vivo della forma tra apici su soliso.** `prova-soliso.sh` non è su questo PC. Bisogna verificare che accetti `-- 'cd ui && bun test'` come un solo argomento: riceve la stessa stringa di prima, ma in una parola sola.
2. **Prova dal vivo di `--setting-sources user`.** Va controllato che l'hook passato con `--settings` resti attivo. La prova della Fase 1.1 della roadmap (il secondo passo tenta `pkill` e viene bloccato) lo mostra.
3. **Il filtro non è una gabbia.** `python3 -c`, `node -e`, perl e gli script in altri linguaggi eseguono qualunque cosa. Dentro uno script shell l'offuscamento passa. Il confine vero resta un utente Unix separato per gli agenti, che non esiste ancora.
4. **Tokenizzatore.** Non è un parser bash completo. Il corpo di un here-document viene letto come comandi (era già così prima): può dare falsi positivi in un documento scritto con `cat <<EOF`.
5. **Approvazioni.** La regola «da soli decide la persona» è una scelta di prodotto: va confermata dal titolare. Restano dal ramo B: `owner` e `admin` hanno gli stessi permessi, e un admin può sospendere l'owner (F6).
6. **Dal ramo A, solo segnalati:** l'installazione e la prova di un server MCP stdio richiedono solo `docs:write` (R4); una passphrase debole viene accettata come chiave del vault, senza KDF (C4). Il percorso Electron attiva ancora il workspace dell'host senza controllo dell'indirizzo.
7. **Dipendenze (ramo B):** `pnpm-lock.yaml` non contiene `@google/genai` e `pnpm-workspace.yaml` non ha `packages`, quindi la CI con pnpm non ricostruisce l'albero; `ws@8.21.0` ha un avviso alto in produzione (si risolve con 8.23.0 nel range attuale). Ogni cambio di dipendenze richiede il sì del titolare.
8. **`.env.example` ha `HOST=0.0.0.0`.** Con la correzione R2, chi parte da quel file trova editor, shell e PTY spenti. Per l'uso locale serve `HOST=127.0.0.1`, oppure `KEPLER_ALLOW_HOST_WORKSPACE=true` su una macchina propria.
