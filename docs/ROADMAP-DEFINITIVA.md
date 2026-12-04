# Kepler: roadmap definitiva (4/12/2026)

Questo documento serve a chi finisce Kepler senza aver partecipato al lavoro fin qui. Elenca tutto quello che manca perché Kepler diventi la casa di sviluppo di er0s e degli altri progetti del titolare. Ogni passo ha un criterio che dice in modo verificabile se è fatto. Un passo non è fatto finché non esiste un test che fallisce senza la modifica e passa con la modifica.

## Cosa deve diventare Kepler

Un'app, desktop e web, dove un **team di agenti verticalizzati** sviluppa e rilascia software vero. Il caso principale è er0s: un binario Rust con PostgreSQL (RLS, pgvector) e una console Next.js. Kepler fa queste cose:

1. **Piani a passi.** Un piano DAG si divide in passi. Ogni passo va a un verticale, gira in un pannello Herdr con il suo worktree e si chiude solo dopo un commit vero e le prove verdi.
2. **Verticali specialisti.** Ogni verticale (frontend, Rust, Postgres, sicurezza, QA, rilascio, agenti e MCP, revisione, documentazione) ha le sue skill, i suoi server MCP, i suoi comandi ammessi e i suoi controlli.
3. **Controlli che bloccano.** Gli errori del mese sono diventati controlli automatici (vedi `LEZIONI-IN-CONTROLLI.md`). Un controllo blocca, non si limita a consigliare.
4. **Prove pesanti fuori dal PC.** Compilazioni e test girano sul server di prova (soliso), uno alla volta.
5. **Misura.** Un banco di prova interno confronta modelli e verticali su compiti veri.

**Modelli:** Claude Code per lavorare (Sonnet per il lavoro normale, Haiku per quello semplice, Opus per giudicare e per il lavoro difficile). **Mai Fable.** Gemini e i servizi Google solo per NotebookLM, immagini e video. Spesa zero: solo abbonamenti già pagati e strumenti gratuiti.

## Documenti da leggere prima

| Documento | Cosa contiene |
|---|---|
| `VERIFICA-PIANO-2026-12-04.md` | Stato vero dei punti P0-P2 del piano originale, con file e riga |
| `LEZIONI-IN-CONTROLLI.md` | Le 91 lezioni del mese tradotte in controlli, i 10 da fare per primi e l'ordine dei lavori |
| `AVVIO-ER0S-IN-KEPLER.md` | La prova vera su er0s, i numeri e come è configurato oggi |
| `VERTICALI-SOTA-2026-12.md` | Le 24 skill dei verticali, con fonti, licenze e strumenti approvati |
| `MCPFS-IN-KEPLER.md` | Come ogni verticale riceve gli strumenti MCP come cartella (mcpfs) |

## Cosa è già fatto (4/12)

- Due difetti gravi corretti: un passo veniva segnato «completed» senza essere stato eseguito (`closedLoop.ts`), e un passo già finito veniva rilanciato (`router.ts`).
- Il passo successivo parte da solo. Un passo si chiude solo se nel worktree c'è un commit vero. Prova vera su er0s superata: piano a 2 passi, Opus poi Sonnet, il secondo passo è partito 14 ms dopo la fine del primo.
- Dodici verticali legati a Claude Code (`scripts/er0sSetup.mjs`). Gli MCP vengono passati con `--mcp-config` e `--strict-mcp-config`, da un file fuori dal worktree con l'impronta verificata.
- C-KILL: un filtro dei comandi (`scripts/commandGuard.mjs`, 177 test) blocca `pkill`, `pgrep -f`, `rm -rf` fuori dal worktree, `sudo`, `ufw`, push su main, `git add -A` e le iniezioni nel comando di prova.
- Coda verso soliso: prima di partire si controllano carico, disco e swap, e l'esito della prova compare nel passo.
- 24 skill dei verticali, con fonte e licenza.
- mcpfs installato sul PC: er0s montato in `~/mcp/er0s`, 30 strumenti. Le descrizioni passano da 9480 a 1303 caratteri, cioè 7 volte meno contesto.

## Roadmap, in ordine

### Fase 1: chiudere il ciclo (prima di ogni altro lavoro)

1. **Prova dal vivo di C-KILL e della coda.** È provata solo dai test.
   Criterio: un piano a 2 passi su un worktree di er0s. Il primo passo cambia un documento e lancia `cargo fmt --all -- --check` su soliso, e si chiude solo dopo l'esito verde. Il secondo passo tenta `pkill` e viene bloccato. Tutti e due finiscono nel registro del piano.
2. **Revisione di sicurezza indipendente** di `scripts/commandGuard.mjs` e `src/server/brain/launchPolicy.ts`. Il revisore deve avere un contesto nuovo e cercare tutti i modi per aggirarli: metacaratteri, sostituzioni di comando, alias, variabili, script del worktree modificati.
   Criterio: ogni aggiramento trovato diventa un test che fallisce e poi passa.
3. **Coda ordinata per le prove su soliso.** Oggi chi arriva prima passa prima, e una prova può aspettare più di 15 minuti senza una posizione visibile. Serve una coda unica con priorità (rilascio, poi correzione, poi lavoro normale), posizione visibile e tempo stimato.
   Criterio: tre passi in coda mostrano la loro posizione, e un passo di rilascio supera i passi normali.
4. **Herdr nativo.** Oggi si fa polling della CLI ogni 4,5 s, al massimo 8 sessioni per giro. Va usato il socket, già scritto in `herdr.ts:1094`, insieme a `agent wait`, `machine reconnect` e `reconcile` all'avvio.
   Criterio: un pannello chiuso a mano si vede in meno di 1 s; dopo un riavvio del backend lo stesso pannello risponde.
5. **Pulizia automatica.** Alla fine di ogni passo si tolgono `~/.vdo/worktrees` e `~/.vdo/mcp`. Oggi ci sono 13 cartelle vecchie.
   Criterio: dopo un piano non resta nessuna cartella.

### Fase 2: i 10 controlli (`LEZIONI-IN-CONTROLLI.md`, sezione «I 10 controlli»)

C-KILL è fatto. Restano, in questo ordine:

1. **C-INDICE-PRIVATO, C-WORKTREE, C-BLOCCO-SCRITTURA, C-HEAD-COMPILA.** Indice git privato per ogni commit; un worktree per missione, creato con `scripts/lavoro.sh` di er0s; nessuna scrittura mentre gira una prova; HEAD estratto con `git archive` e compilato dopo il commit.
2. **C-CODA-PESANTE, C-CARICO, C-DISCO.** Fatto in parte: l'attesa c'è. Manca il blocco quando la soglia viene superata durante il lavoro.
3. **C-GATE-SHA, C-TEST-CRATE, C-UNO-ALLA-VOLTA** nel profilo Rust e Postgres. Un passo non passa a «pronto» se fmt, clippy `-D warnings` o i test dei crate toccati sono rossi. Un solo rilascio alla volta.
4. **C-SVEGLIA, C-VISTA-SESSIONI.** Una scadenza annunciata ha la sua sveglia; un passo fermo da N minuti manda un avviso.
5. **C-CERCA, C-DECISIONI, C-MEMORIA-REPO.** All'avvio di un passo si leggono la memoria e le decisioni del repo (in er0s `docs/decisioni/` e `docs/REGOLE-FARE-NON-FARE.md`). Una domanda al titolare deve dire dove si è già cercato.
6. **C-SEGRETI-PUSH, C-SEGRETI-STAMPA, C-STAMPA-DATI.** gitleaks prima di ogni push; l'uscita del pannello ripulita dai segreti; sui server dei clienti solo conteggi. Inoltre la chiave del Vault nel demone (P0-4).
7. **C-POST-RILASCIO, C-MISURE, C-CONFRONTO-DOMINIO.** Dopo un rilascio, collaudo nel browser con una sessione vera alle 11 misure: 360x780, 390x844, 412x915, 768x1024, 820x1180, 1024x768, 1180x820, 940x1000, 1280x800, 1440x900, 1920x1080. Per i siti dei clienti, confronto tra vecchio e nuovo sul dominio vero.
8. **C-UNO-ALLA-VOLTA, C-DISCO-NODO, C-COMANDO-RILASCIO.** Prima di un rilascio: disco del nodo, dimensione del backup e comando dell'ultimo rilascio riuscito.
9. **C-LEZIONE-CONTROLLO.** Ogni lezione nuova del file delle lezioni del titolare entra nella tabella con il suo controllo e il suo test.

### Fase 3: verticali veri

1. **Comandi ammessi per verticale.** Rust e Postgres li hanno. Mancano frontend (`tsc`, `eslint`, `bun test`, `next build`, Playwright), sicurezza (gitleaks, `cargo deny`, osv-scanner), rilascio e documentazione.
2. **Un mount mcpfs per verticale**, con solo i server e gli strumenti di quel verticale (`MCPFS-IN-KEPLER.md`). Le letture di `~/mcp/*` sono già ammesse.
3. **Strumenti approvati dal titolare il 4/12**, gratis, da collegare:
   - `@google/design.md` (linter);
   - `cargo deny` con `deny.toml`;
   - osv-scanner;
   - `@playwright/test` con `@axe-core/playwright`;
   - aggiornamento di `chrome-devtools-mcp` alla 1.15, con le statistiche spente;
   - aggiornamento di `modern-web-guidance`.

   Rimandati: pgBackRest e cargo-cyclonedx.
4. **Cinque strumenti dalle stelle GitHub del titolare**, approvati. Si prendono solo testi e procedure, con attribuzione e licenza:
   - `cloudflare/security-audit-skill`, per la sicurezza;
   - `google/elephant-goldfish-model`, solo i prompt di revisione e `drift-report`, per revisione e documentazione;
   - `alibaba/open-code-review` in modo delegato, senza chiavi API, per la revisione;
   - uno solo fra `Egonex-AI/Understand-Anything`, graphify e openwiki, per le visite guidate del codice;
   - `virgiliojr94/book-to-skill`, per la documentazione.
5. **Scuola del codice.** Per ogni verticale si scelgono i 10 repo GitHub migliori dell'area. I criteri sono la manutenzione nel 2026, l'uso in produzione, la qualità riconosciuta e la licenza: le stelle da sole non bastano. Si studiano sul codice vero:
   - architettura e confini dei moduli;
   - forma delle funzioni;
   - gestione degli errori;
   - come scalano;
   - test;
   - commenti, sempre in inglese, che spiegano il perché.

   Vale come regola solo un pattern usato da almeno 3 repo su 10. Per ogni verticale nascono tre cose: `docs/scuola/<verticale>.md`, una skill corta in inglese `skills/scuola-<verticale>/SKILL.md` e controlli automatici (lint) che la fanno rispettare.
   Criterio: le 10 differenze più grandi fra er0s e la scuola Rust e TS, con file e riga. Il lavoro iniziato il 4/12 sta sul ramo indicato in fondo.
6. **Kit frontend di Google, già dentro (PR #5).** Ogni marchio ha un DESIGN.md generato dal suo kit, dinamico e mai scritto a mano. Si punta a WCAG 2.2 AAA, con bersagli da 44-48 px e focus visibile. Ogni modifica a una pagina porta l'elenco di cosa c'era prima e cosa c'è adesso. Una pagina non si ridisegna mai senza il sì del titolare.

### Fase 4: misura

1. **Banco di prova interno** (`scripts/banco-modelli`): 10-15 compiti presi da PR già unite, ognuno riportato a com'era prima della correzione. Le classi sono:
   - correzione piccola;
   - test rosso da capire;
   - registrazioni dopo una fusione;
   - sicurezza;
   - regola di prodotto;
   - testo.

   Per ogni modello e verticale si misurano il compito risolto con le prove verdi, i test indeboliti (devono essere 0), il tempo al primo commit e quello totale, e i difetti trovati dalla revisione a freddo. Gira di notte su soliso, una volta a settimana e a ogni modello nuovo.
   Criterio: un file `docs/banco/AAAA-MM-GG.md` per ogni giro. Lo stesso compito si confronta prima e dopo la scuola del codice.
2. **Una settimana d'uso vero.** Un lavoro di er0s al giorno passa da Kepler. Si confrontano errori e tempi con lo stesso lavoro fatto a mano. I lavori lunghi e i verticali in parallelo arrivano solo dopo.

### Fase 5: pulizia e accessi

1. **Codice legacy.** 115 file di test di Yoji e Convex sono rossi (`convex/`, `src/renderer`): si tolgono o si sistemano. Un test rosso nuovo deve vedersi subito.
2. **Persistenza unica.** Oggi i dati stanno doppi, in JSON e in SQLite: resta solo SQLite, con un percorso di migrazione.
3. **OIDC.** Manca la rotta `/auth/oidc/callback`, quindi il login non si completa. Va aggiunta con `state` e `nonce` legati al browser.
4. **2FA e passkey**, che oggi mancano. **Cookie di sessione** con `SameSite=Strict`.
5. **Provider.** Va corretto `anthropic_compatible`. La compattazione deve fare un riassunto con il modello, non tagliare con un'euristica.
6. **Studio del repo** automatico dopo ogni push, non solo su richiesta.

## Regole che valgono sempre

- Il codice, i commenti, i nomi e i messaggi di log sono in inglese. I testi per le persone sono in italiano.
- Nessuna dipendenza nuova senza il sì del titolare. Spesa zero.
- Mai segreti in file, commit o terminale. gitleaks prima di ogni push.
- Mai `pkill` o `pgrep -f` per nome: solo `kill <pid>`.
- Mai push diretto su main: si usa un ramo e una PR.
- Un errore si corregge, si documenta e diventa un controllo automatico nello stesso giro.

## Rami aperti al 4/12

- `lavoro/scuola-codice` (testa `db55815`): scuola del codice per Rust, Postgres e CLI, più una parte di TS. È passata da due revisori a freddo, ma **non va fusa** finché non si correggono i loro rilievi:
  - `rust-backend.md`:
    - conteggi da rifare: P4 sealed 7/10, P5 errore opaco circa 6/10, P10 token di cancellazione, P14 `missing_docs` 7 repo, P17 audit e lint;
    - P7 e P16 riportano «10/10» senza una misura;
    - l'esempio di P16 è sbagliato (è codice di sqlx).
  - `cli-strumenti.md`:
    - conteggi: P2 8/10, P10 6/10, P7 5 repo;
    - P6 deve dichiarare il criterio di conteggio;
    - c'è un trattino lungo da togliere (riga 293) e due premesse inutili (righe 28 e 255).
  - `postgres-sql.md`:
    - P6 passa a 4/10 e P7 ha i conteggi da correggere;
    - P8 non è riproducibile;
    - P10 è falso su pgmq: tre `EXECUTE` usano `||`, da adattare anche in PG-12;
    - va tolto un elenco di tre divieti forzato (riga 224).
  - Dopo le correzioni si lancia `scripts/scuola/verifica-esempi.py`.
  - Restano da fare: il verticale TS e Next completo, la sicurezza e il confronto con er0s (le 10 differenze).
- PR #1 di dependabot: da valutare.
