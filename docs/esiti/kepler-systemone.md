# Esito: kepler-systemone (6/12/2026)

Base: `origin/main` a `457ae93`. Ramo `lavoro/kepler-systemone`. Modello: Sonnet, nessun sottoagente.

**Non ho compilato e non ho lanciato bun, vitest né tsc**, come chiede il mandato. Tutti i test qui sotto sono scritti ma mai visti passare. Le prove le lancia il coordinatore su soliso. L'unica cosa eseguita su questo PC è `node scripts/proofLive.mjs guard` (5 casi su 5 corretti) e alcune chiamate dirette a `commandGuard.mjs` con `node`.

## Cosa è stato fatto

| Criterio | Commit | Cosa fa | File principali |
|---|---|---|---|
| KS-1 Scelta per passo | `4e2d8d6` | Ogni passo ha `kind`, `level` e la durata ricavata dal passo. `chooseRoute` legge la tabella (Zod, percorso da `KEPLER_ROUTE_TABLE`, poi `~/.cache/er0s-porta/instradamento.json`), salta il fornitore fermo di `motori.json` (`KEPLER_ENGINES_STATE`) e passa al successivo. Claude: Opus per il difficile e la revisione, Sonnet per il normale, Haiku per il facile, mai Fable. OpenCode: il modello gratuito della rotta. Il passo mostra «modello X scelto dalla rotta Y». Senza tabella non cambia nulla. | `src/server/brain/routeTable.ts`, `planDispatch.ts`, `src/shared/commandCenter.ts` |
| KS-2 Dalla chat al piano | `eb7812a` | La chat già trasformava il messaggio in un piano a passi con il verticale. Ora la risposta elenca ogni passo con tipo, livello e modello scelto, e la vista del piano mostra la stessa riga. L'avvio è l'`execute` esistente. | `brain/router.ts`, `BrainView.tsx` |
| KS-3 Pagina del banco | `fa3eeef` | `GET /brain/bench` legge tabella, stato dei fornitori e ultimo giro. Vista «Banco modelli» con risultati per modello (punti e secondi medi) e rotte. Lavoro delle 06:30: `KEPLER_BENCH_COMMAND` (array JSON, senza shell) gira ogni giorno alle 06:30, esito e uscita ripulita vanno in `~/.cache/er0s-porta/banco-kepler.json`. Spento se la variabile manca. | `brain/benchBoard.ts`, `brain/morningBench.ts`, `BenchView.tsx`, `server.ts` |
| KS-4 Herdr via socket | `79c3d64` | Il monitor si abbona a `pane.closed`, `pane.exited`, `pane.agent_status_changed` (protocollo 22, `events.subscribe`). Un pannello chiuso a mano ferma subito la sessione, manda il passo in `review_required` e toglie le cartelle del passo. Un cambio di stato legge il pannello subito. Il polling resta come ripiego. All'avvio parte un `reconcile`. | `integrations/herdrEvents.ts`, `herdrLiveMonitor.ts` |
| KS-4 Prova dal vivo | `f19c0f5` | `scripts/proofLive.mjs`: `guard` manda al filtro il JSON vero del pannello in un worktree finto; `plan` controlla il registro del piano. Procedura in `docs/PROVA-DAL-VIVO.md`. | `scripts/proofLive.mjs`, `docs/PROVA-DAL-VIVO.md` |
| KS-4 Pulizia | già fatto | La pulizia a fine passo era già in `main` (PR #10, `b314910`): `cleanupStepArtifacts`. Ora vale anche per il pannello chiuso a mano. Nessun codice nuovo per questo punto. | |
| KS-5 Regole all'avvio | `c9f891f` | `.kepler/OWNER_RULES.md` con `~/.claude/CLAUDE.md`, `docs/REGOLE-FARE-NON-FARE.md` e `docs/decisioni/*.md` del repo (letti dal checkout del repo, non dal worktree) e l'elenco dei posti già cercati. Le righe `NON FARE/VIETATO/MAI: \`comando\` — motivo` diventano un file protetto `lessons.json`: `commandGuard.mjs --lessons` blocca il comando con la lezione come motivo; file illeggibile = blocco. | `integrations/repoRules.ts`, `protectedGuardConfig.ts`, `scripts/commandGuard.mjs` |

## Comandi da lanciare su soliso

```
bun run typecheck
bunx vitest run src/server/brain/routeTable.test.ts src/server/brain/benchBoard.test.ts src/server/brain/planExecute.test.ts \
  src/server/integrations/herdrEvents.test.ts src/server/integrations/herdrLiveMonitor.test.ts \
  src/server/integrations/repoRules.test.ts src/server/integrations/protectedGuardConfig.test.ts \
  scripts/commandGuard.test.ts scripts/proofLive.test.ts
bun run test        # confrontare i rossi con la base 457ae93
bun run build:electron
```

Poi la prova dal vivo di `docs/PROVA-DAL-VIVO.md`.

## Punti da guardare

- **Il formato delle regole non esiste ancora in er0s.** Ho scelto `NON FARE: \`comando\` — motivo` (anche `VIETATO`, `MAI`). Se `docs/REGOLE-FARE-NON-FARE.md` di er0s usa un'altra forma, `parseForbiddenCommands` non vede nulla e il blocco resta spento: va adattato il parser o il file.
- **Il nome dell'agente nella tabella** è inteso così: contiene «claude» oppure «opencode». Altri nomi (codex, gemini) vengono saltati. `motori.json` è abbinato per modello tra le parentesi quadre o per nome del fornitore.
- **OpenCode mai su verticali pesanti o di revisione.** Quei pannelli hanno bisogno del filtro C-KILL, che esiste solo per Claude. Per loro vale il primo Claude della rotta.
- **Risultati del banco**: la pagina legge punti e secondi dalla tabella delle rotte. Non conosco un altro file di risultati: se esiste, va aggiunto a `readBenchBoard`.
- **I tipi nuovi** (`codice-rust`, `posta`, ...) non servono modifiche: se la tabella non ha la chiave, si cade sul tipo generico (`codice-rust` → `codice`).
- **Regola del repo contro il mandato.** `AGENTS.md` lascia push e PR al revisore; il mandato chiede di spingere ogni commit e aprire la PR. Ho seguito il mandato. Non ho fuso nulla.
- **Identità git.** La macchina non ha `user.name` e `user.email`. Ho usato per i commit, con variabili d'ambiente e senza toccare la configurazione, l'identità già presente nella storia del repo (`autcir`).
- Non ho potuto verificare i tipi: possibili correzioni da `tsc`, soprattutto in `BenchView.tsx` e nei test con i cast.

## Registro

PR: #18 (https://github.com/autcir/kepler/pull/18)

```
SPINTO 4e2d8d6 KS-1
SPINTO eb7812a KS-2
SPINTO fa3eeef KS-3
SPINTO 79c3d64 KS-4 (Herdr)
SPINTO f19c0f5 KS-4 (prova dal vivo)
SPINTO c9f891f KS-5
```
