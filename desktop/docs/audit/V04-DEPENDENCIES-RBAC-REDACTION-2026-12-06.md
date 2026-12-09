# V04 Security · Dipendenze, confini RBAC e redazione delle credenziali

- **Data**: 2026-12-06
- **Base**: `b379094146678e376d330ae0dff9ad6cc9de6a03` (ramo `kepler/herdr-opencode-cc6a8e-ecnt`, worktree `mission-3tVpDj`)
- **Ambito**: albero delle dipendenze, controlli RBAC del BFF `/api/v1`, redazione dei segreti in log e audit.
- **Metodo**: ispezione del codice, audit dei lockfile, prove positive e negative con Vitest, typecheck TypeScript.

## 1. Esito

| # | Gravità | Tema | Stato |
| :--- | :--- | :--- | :--- |
| F1 | Alta | Auto-approvazione possibile per chi ha `approvals:decide` | **Corretto** |
| F2 | Media | Limite di velocità e blocco accessi aggirabili con `X-Forwarded-For` falsificato | **Corretto** |
| F3 | Media | Redazione incompleta di formati di segreto comuni | **Corretto** |
| F4 | Alta | `pnpm install --frozen-lockfile` non può ricostruire l'albero | **Da decidere** (serve il sì del titolare) |
| F5 | Media | Avvisi noti: 1 alto in produzione (`ws` via `@google/genai`), 24 con gli strumenti di build | **Da decidere** |
| F6 | Media | `owner` e `admin` hanno gli stessi permessi; un admin può sospendere l'owner | **Da decidere** (scelta di prodotto) |

Ogni difetto corretto ha una prova che fallisce sul codice di base e passa dopo la correzione. Il controllo dei segreti (`node scripts/leakcheck.mjs`) è verde: 1204 file, nessun segreto.

## 2. Difetti corretti

### F1 · Auto-approvazione (OWASP A01 Broken Access Control)

`POST /approvals/:id/decide` verificava solo il ruolo. Chi apriva una richiesta e aveva `approvals:decide` (owner, admin, tech_lead, devops, reviewer) poteva approvarla da solo, contro la regola «self-approval strictly blocked» e contro `selfApprovalBlocked: true` restituito dal Policy Engine. Lo stesso valeva per `POST /governor/decisions/:id/authorize` e per il cancello di sicurezza del Brain: chi chiedeva un piano rischioso poteva approvarlo.

Correzione:

- `Approval.requesterUserId` (facoltativo) registra l'account che apre la richiesta.
- `POST /approvals` lo valorizza sempre; il cancello del Brain (`src/server/brain/router.ts`) registra la persona che ha chiesto il piano.
- `POST /approvals/:id/decide` risponde `403` se chi decide è lo stesso account e scrive un record `denied` (`approval:self_approval_denied`) nella catena di audit.
- `POST /governor/decisions/:id/authorize` blocca il proponente umano allo stesso modo (`governor:decision:self_authorization_denied`). Un modello che propone resta approvabile da una persona: non è auto-approvazione.

File: `src/shared/commandCenter.ts`, `src/server/api.ts`, `src/server/governor/router.ts`, `src/server/brain/router.ts`.

Prove: `src/server/api.test.ts` «blocks self-approval…» e `src/server/brain/engine.test.ts` «System 3 Security Gate…». Sul codice di base la decisione personale restituiva `200`; ora `403`, e un revisore diverso ottiene `200`.

### F2 · Blocco accessi aggirabile (OWASP A07 Authentication Failures)

`clientIp()` leggeva `X-Forwarded-For` senza condizioni. Il client sceglie quel valore, quindi ogni tentativo poteva usare una chiave nuova per il limite di velocità e per il blocco dopo 5 password sbagliate. La stessa debolezza valeva per `/auth/login`, `/auth/claim`, `/auth/accept-invite` e il limite generale dell'API, con crescita non limitata delle mappe del `RateLimiter`.

Correzione: l'indirizzo del socket identifica il client. `X-Forwarded-For` si legge solo con `AUTCIR_TRUST_PROXY=true`, dichiarato in `.env.example`.

File: `src/server/api.ts`, `.env.example`.

Prove: `src/server/api.test.ts` «keys login lockout on the socket address…». Sei password sbagliate con sei indirizzi `X-Forwarded-For` diversi: sul codice di base tutte `401`, dopo la correzione la sesta `429`.

### F3 · Redazione incompleta (OWASP A09 Logging and Alerting Failures)

`redactSecrets()` copriva Bearer, PAT GitHub, chiavi `sk-`, token Slack e URL con credenziali. Mancavano: chiavi private PEM, JWT, chiavi AWS, chiavi Google, token npm, chiavi Stripe, webhook Slack, intestazione `Basic`, coppie JSON (`"password": "…"`) e intestazioni `x-api-key`/`api_key`/`access_token`. La redazione è usata dalla catena di audit e dagli errori di integrazione, quindi un segreto in un messaggio d'errore poteva finire nel registro immutabile.

Correzione: nuovi schemi in `REDACTION_PATTERNS`, con una prova che controlla sia i segreti rimossi sia il testo normale lasciato intatto (`Authorization: approved by…` resta leggibile: si toglie il valore, non la parola del registro).

Un secondo difetto della stessa funzione è emerso dal rosso intermittente della suite: i confini di parola `\b` dopo classi che includono `-` e `_` non chiudono il segreto quando l'ultimo carattere è un separatore. Una chiave Google `AIza…` che termina con `-` non era redatta affatto (circa 1 caso su 64, la causa della prova casuale instabile); un JWT, una chiave `sk-…` o un token Slack che terminano con `-`/`_` lasciavano il carattere finale in chiaro. I pattern ora chiudono con un lookahead negativo `(?![A-Za-z0-9_-])` (e la classe del token Slack accetta anche `_`). Una sonda su 200.000 campioni casuali per Google, JWT, `sk-` e Slack porta a zero i segreti non redatti (prima: 1.57% Google, 22% Slack).

File: `src/server/security.ts`, `src/server/security.test.ts`.

Prove: la prova esistente «redacts private keys, JWTs…» copre i formati; la nuova «redacts keys whose last character is a separator» costruisce per concatenazione una chiave Google, un JWT, una `sk-` e un token Slack che terminano con `-`/`_` e verifica la redazione completa. Sul pattern precedente questa prova e quella casuale fallivano; ora passano, e `src/server/security.test.ts` resta verde su 40 esecuzioni consecutive.

### Altro cambio: segreto finto che faceva fallire il controllo dei segreti

`src/server/p0p1p2.test.ts` assegnava a `GITHUB_WEBHOOK_SECRET` una costante fissa di prova, riconosciuta da gitleaks come `generic-api-key`, quindi `node scripts/leakcheck.mjs` usciva 1 già sulla base. Il valore ora si genera a runtime (`randomBytes`), come nella revisione parallela. Nessun cambio di comportamento del test.

## 3. Difetti da decidere (non corretti di proposito)

### F4 · L'albero non si ricostruisce (OWASP A03 Software Supply Chain Failures)

- `pnpm-workspace.yaml` non ha il campo `packages`. Con pnpm 9.12.3 ogni comando di workspace si ferma con `ERR_PNPM_PACKAGES_FIELD_MISSING` («packages field missing or empty»), quindi anche `pnpm install --frozen-lockfile` della CI.
- `pnpm-lock.yaml` non contiene `@google/genai`, che è in `package.json` (`^3.7.0`). Il lockfile non descrive il manifesto.
- La CI usa `pnpm/action-setup@v6` con `package_json_file`, ma `package.json` non ha `packageManager`: l'azione non sa quale versione di pnpm usare.

Riprodurre: in una copia dei soli `package.json`, `pnpm-lock.yaml` e `pnpm-workspace.yaml`, `pnpm install --frozen-lockfile --ignore-scripts --lockfile-only` esce 1. La correzione richiede rigenerare il lockfile, cioè un cambio di dipendenze: serve il sì del titolare.

Non corretto anche perché il commit precedente (`b379094`) documenta che GitHub Actions è bloccato per fatturazione.

### F5 · Avvisi nelle dipendenze transitive

| Comando | Uscita | Esito |
| :--- | :--- | :--- |
| `pnpm audit --prod --audit-level high` | 0 | «No known vulnerabilities found», ma il grafo pnpm non contiene `@google/genai` (vedi F4): il verde non è affidabile |
| `pnpm audit --audit-level low` (tutte) | 1 | 30 avvisi: 1 critico, 23 alti, 6 medi |
| `bun audit` (tutte) | 1 | 24 avvisi: 20 alti, 4 medi |
| `bun audit --prod` | 1 | 1 avviso alto: `ws@8.21.0` (`GHSA-37g9-w4hg-h9qr`) via `@google/genai` e `convex` |

Pacchetti: `cross-spawn` (critico, solo Windows), `tar@7.5.24`, `ws@8.21.0`, `minimatch@10.2.6/9.0.9/5.1.9/3.1.5`, `glob@7.2.3`. La maggior parte arriva da `electron-builder` e dai suoi strumenti di pacchettizzazione, che girano solo sulle macchine che compilano. `ws` però è raggiungibile anche in produzione attraverso `@google/genai`; pnpm non lo vede perché il lockfile non contiene quella dipendenza. Finché il lockfile non descrive il manifesto, l'unico controllo di produzione affidabile è quello di bun, che segnala 1 avviso alto su `ws`.

Un aggiornamento cambia il lockfile: va approvato dal titolare. `ws` si risolve in `8.23.0` dentro il range attuale (`^8.21.0`); `tar` (7 → 8) e `cross-spawn` richiedono un salto di versione maggiore.

### F6 · `owner` e `admin` sono equivalenti

`ROLE_PERMISSIONS` assegna a `owner` e `admin` la stessa lista. Il documento di sicurezza dice che l'owner ha «billing/budget limits, role assignment», ma l'admin ha gli stessi permessi, compreso `governance:write`, e può cambiare il ruolo o sospendere l'owner (`PATCH /team/members/:id`). Non è un'escalation di dati (i permessi sono identici), è un rischio di governo: un admin può togliere di mezzo l'owner. Correggerlo richiede una scelta di prodotto (per esempio: solo l'owner assegna il ruolo `owner`, e l'ultimo owner attivo non si sospende).

## 4. Cosa è stato verificato

| Controllo | Comando | Uscita | Esito |
| :--- | :--- | :--- | :--- |
| Typecheck server e shared | `tsc --noEmit -p tsconfig.node.json` | 0 | pulito |
| Typecheck renderer | `tsc --noEmit -p tsconfig.web.json` | 0 | pulito |
| Prove del server | `vitest run src/server` | 0 | 30 file, 189 prove passate |
| Prove nuove e vicine | `vitest run src/server/security.test.ts src/server/api.test.ts src/server/brain/engine.test.ts src/server/governor/phase10.test.ts src/server/p0p1p2.test.ts` | 0 | 5 file, 40 prove passate |
| Le prove nuove falliscono sul codice di base | stesse prove con le correzioni messe da parte, una alla volta | 1 | 4 prove rosse: F1 (approvazione generica), F1 (cancello del Brain), F2, F3 |
| Redazione stabile con separatori finali | sonda su 200.000 campioni casuali + 40 esecuzioni consecutive di `security.test.ts` | 0 | nessun segreto residuo; 40/40 verdi |
| Controllo dei segreti | `node scripts/leakcheck.mjs` | 0 | 1204 file passano gitleaks |
| Suite completa | `vitest run --maxWorkers=2` | 1 | 2968 passate, 182 fallite, 114 file (eseguita prima degli ultimi ritocchi a test e documenti; typecheck e prove del server rilanciati sull'albero finale) |

Le 182 prove rosse della suite completa non dipendono da questa modifica. Gli stessi file falliscono in un altro worktree dello stesso repository (`mission-zZuFPO`, revisione `48ef7e2`, che non tocca i file citati): per esempio `src/renderer/src/updateCard.test.ts`, `src/shared/uploads.test.ts`, `convex/account.test.ts`. Sono errori d'ambiente (React DOM server, `convex-test`, `icons.tsx`) già presenti.

Sull'albero finale di questa revisione sono stati riprodotti: typecheck `node`/`web` 0, prove mirate 40/40, prove del server 189/189, controllo dei segreti 1204 file. La suite completa e le prove sul codice di base sono quelle registrate sopra.

Ripetuti da un contesto nuovo sul commit `5150ee4` (2026-12-06 12:23), con gli stessi esiti: typecheck `node`/`web` 0, prove mirate 39/39, prove del server 188/188, controllo dei segreti 1204 file.

Sul commit successivo che completa la redazione dei separatori finali (2026-12-06 12:41) sono stati riprodotti: typecheck `node`/`web` 0, prove mirate 40/40, prove del server 189/189, sonda su 200.000 campioni a zero segreti residui, 40 esecuzioni consecutive di `security.test.ts` verdi, controllo dei segreti 1204 file.

Verifica finale sul codice di HEAD (`a59a28d`; i commit successivi toccano solo questo documento), rieseguita da un contesto nuovo alle 13:13 con gli stessi esiti: `bun run typecheck` (tsc `node` e `web`) uscita 0; `vitest run` dei cinque file mirati 40/40; `vitest run src/server` 30 file e 189 prove; `node scripts/leakcheck.mjs` 1204 file passano gitleaks. L'albero di lavoro è pulito.

## 5. Cosa non è stato controllato

- Il backend Convex è stato letto solo per la cifratura dei token (`convex/tokens.ts`: AES-256-GCM con AAD legata a tabella, campo e riga) e per il controllo owner in `convex/lib.ts`. Non è una revisione completa del web editing.
- Renderer, IPC Electron e processi principali non rientrano in questa missione.
- Nessuno scanner di vulnerabilità esterno è installato (`osv-scanner`, `trivy` non ci sono): non sono stati eseguiti e non si dichiarano puliti. `cargo-deny` non si applica a questo repository TypeScript.
- Non è stato generato un SBOM CycloneDX 1.5: manca uno strumento di generazione (`syft`, `cyclonedx-npm` non sono installati) e comunque il lockfile non descrive il manifesto (F4), quindi l'SBOM sarebbe incompleto. Va prodotto dopo il sì al rifacimento del lockfile.
- La CI su GitHub non è stata eseguita (fatturazione bloccata, vedi `docs/ai-studio/REVISIONE-AI-STUDIO-2026-12-06.md`).

## 6. Sovrapposizione con un'altra revisione V04

Nello stesso repository esiste già un commit successivo alla base, `48ef7e2` («fix(security): tighten RBAC, bind-host and credential redaction», worktree `mission-zZuFPO`, documento `docs/audit/V04-SECURITY-REVIEW-2026-12-06.md`), che corregge in parte gli stessi punti: redazione di Google/AWS/GitLab/npm/JWT/PEM/Basic, errore 500 generico con messaggio redatto, isolamento delle sessioni del terminale web, controllo dell'indirizzo di ascolto, rimozione dei segreti sigillati dai backup. Quel commit lascia l'auto-approvazione fra i punti «segnalati, non cambiati»; questa revisione la chiude.

Le due revisioni si sovrappongono in `src/server/security.ts` e `src/server/api.ts`. Vanno riconciliate dal revisore, non fuse alla cieca: gli schemi di redazione sono compatibili ma non identici, e `p0p1p2.test.ts` porta la stessa correzione del segreto finto.
