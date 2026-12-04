# mcpfs in Kepler

Stato: proposta, 4 dicembre 2026. Nessun codice di Kepler è stato toccato.

mcpfs (OpenAI, Rust, Apache-2.0, https://github.com/openai/mcpfs) trasforma un server MCP in una cartella in sola lettura. Ogni strumento è un file eseguibile: `ls tools` dà l'elenco, `tools/nome --help` dà il manuale, `tools/nome '{...}'` lo esegue. Un agente legge solo ciò che gli serve, invece di caricare nel contesto tutti gli schemi.

## Perché

Prova fatta sul server MCP di er0s (29 strumenti):

| Cosa entra nel contesto | Caratteri |
| --- | --- |
| MCP classico: nome, descrizione e schema di tutti gli strumenti (`tools/list`) | 9480 |
| mcpfs: `ls tools` (529) più un solo `--help` (774) | 1303 |

Circa 7 volte meno. Il guadagno cresce con il numero di strumenti e di server.

## Come si usa sul PC

Tre programmi: `mcpfs`, `mcpfs-fusefs`, `mcpfs-virtiofs`. Si compilano su soliso (non sul PC) e vanno in `~/.local/bin/`. La compilazione dà una dipendenza da OpenSSL 4, che il PC non ha: le due librerie stanno in `~/.local/lib/mcpfs/` e i programmi le trovano da soli (RUNPATH, `-C link-arg=-Wl,-rpath,...` in compilazione).

Montaggio stdio, già provato con er0s:

```
mcpfs-fusefs mount stdio:// ~/mcp/er0s -- ~/.local/bin/er0s-mcp-holding
```

Il comando `mcpfs-er0s start|stop|status` lo avvia con `systemd-run --user --unit=mcpfs-er0s` e lo smonta con `fusermount3 -u`. Con l'ingresso in una pipe gli strumenti vogliono un oggetto JSON: `tools/nome '{}'`.

## Un montaggio per ogni pane o verticale

Idea: ogni pane Herdr riceve il suo montaggio, con solo i server e gli strumenti del suo verticale.

1. Kepler sa già quali MCP sono attivi per una missione (`InstalledMcpServer`, campo `enabled`, elenco `tools`).
2. Per ogni missione crea una cartella `<worktree>/.kepler/mcp/` e lancia un solo `mcpfs-fusefs mount` con un `--server NOME URI` per ogni MCP attivo del verticale (HTTP con `--bearer-token-env`, stdio con `--command`).
3. Gli strumenti non ammessi al verticale non compaiono: il filtro si fa al montaggio, non con un permesso dato all'agente. mcpfs oggi non filtra gli strumenti per nome. Si può ottenere con un server MCP intermedio che espone solo l'elenco ammesso, oppure aggiungendo il filtro a monte (da fare, vedi rischi).
4. L'agente (Claude, Codex) non riceve più `--mcp-config` né `-c mcp_servers.*`. Riceve nel prompt di avvio una riga: gli strumenti sono in `.kepler/mcp/tools`, si leggono con `ls` e `--help`.
5. Alla chiusura del pane Kepler smonta con `fusermount3 -u` e ferma l'unità. Un montaggio per pane, mai condiviso fra pane di verticali diversi.

## Passare da virtio-fs in una sandbox

`mcpfs-virtiofs` serve la stessa cartella a una macchina virtuale (QEMU con vhost-user). Il programma gira sul PC, fuori dalla sandbox, e tiene lui le credenziali. Nella sandbox entra solo la cartella in sola lettura.

```
mcpfs-virtiofs --guest-helper /usr/local/bin/mcpfs --uid 1000 --gid 1000 \
  --server er0s ... "$XDG_RUNTIME_DIR/mcpfs-<pane>.sock"
```

Nel guest: `mount -t virtiofs -o ro mcpfs /mnt/mcp`, con `mcpfs` e Bash installati. I token restano nell'ambiente del processo sull'host (`--bearer-token-env`) e il guest non li vede mai. Un demone serve una sola connessione: un socket e un demone per ogni sandbox, il socket in una cartella privata (mcpfs lo crea con permessi 0600).

## Dove agganciarlo nel codice

- `src/server/integrations/herdr.ts`, funzione `spawnHerdrPane` (circa riga 470): qui Kepler crea il workspace Herdr, avvia `herdr agent start` e passa agli agenti gli MCP (`-c mcp_servers.*` per Codex, `--mcp-config` per Claude, circa righe 535-565). È il punto dove, invece di costruire quegli argomenti, si monta mcpfs e si aggiunge la riga al prompt iniziale. Lo smontaggio va nel punto in cui il pane si chiude.
- `src/server/integrations/missionContextMaterializer.ts`, funzione `materializeMissionContext` (righe 140-170): oggi scrive `.kepler/mcp.json` e `.mcp.json` nel worktree. Qui nasce l'elenco dei server del verticale: lo stesso elenco può diventare gli argomenti `--server` del montaggio. Chiamata da `src/server/autonomous/herdrRouter.ts` (riga 180), `src/server/brain/router.ts` (948) e `src/server/brain/llmStream.ts` (974).
- `src/server/integrations/mcpStdio.ts`: `parseSafeStdioCommand` accetta solo `npx`, `node`, `uvx`, `python3`, `docker` e rifiuta i caratteri di shell. Va riusato per i comandi stdio, così mcpfs non apre una strada più larga di quella di oggi.
- Il verticale arriva da `EngineeringVertical` nello stesso materializzatore.

Passi di lavoro, in ordine: (1) un modulo `mcpfsMount.ts` che monta e smonta e non fa altro; (2) prova su un pane solo, con un solo server; (3) filtro degli strumenti per verticale; (4) sandbox virtio-fs. Dietro un interruttore: se mcpfs non c'è, Kepler usa il percorso di oggi.

## Rischi

- mcpfs si dichiara una demo, non pronta per la produzione. Va usato solo con server di cui ci si fida.
- Il montaggio legge subito l'elenco degli strumenti. Un server lento o guasto ritarda l'avvio di tutti i server dello stesso montaggio. Per questo un montaggio per pane, con un limite di tempo deciso da Kepler, e un server lento non deve fermare un pane che non lo usa.
- Chi esegue gli strumenti agisce con le credenziali del server: un processo che può eseguire un file in `tools/` ha gli stessi poteri del token. Sola lettura riguarda il filesystem, non gli effetti degli strumenti (per er0s anche `er0s_mail_invia_bozza`, `er0s_calendario_crea`, che passano comunque dalle approvazioni di er0s). Con mcpfs il permesso va dato al montaggio, non al singolo agente.
- Nessun filtro per strumento: oggi si ottiene solo montando un server che espone meno strumenti.
- Dipendenza da OpenSSL 4: chi installa su un'altra macchina deve portare le due librerie o compilare lì.
- Lettura del codice (4 dicembre): nessuna chiamata di rete oltre al server indicato, nessuna scrittura fuori dal montaggio, redirect HTTP disattivati, 6 blocchi `unsafe` tutti spiegati (ioctl, umask del socket, stat, geteuid). Il token HTTP viaggia in chiaro con `http://`: usare solo `https://`.
