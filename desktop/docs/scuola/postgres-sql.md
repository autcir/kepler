# Scuola del codice: Postgres e SQL

Questa scuola dice come si scrive SQL, come si cambia uno schema e come si prova, copiando i repo che lo fanno meglio. Ogni regola ha un conteggio «N/10»: quanti dei dieci repo la usano, contato con `grep` sui file veri il 4 dicembre 2026. Gli esempi sono righe copiate da quei repo (massimo 15 righe, licenza scritta). Il controllo `scripts/scuola/verifica-esempi.py` li confronta con i file scaricati.

Il verticale è più corto dei primi due. Non misura il codice di er0s.

## 1. Come abbiamo scelto

- Il «codice» qui è SQL, migrazioni, estensioni e gli strumenti che li controllano. Per questo ci sono anche un linter, un tool di migrazione e una libreria di test.
- Manutenzione: ultimo push nel 2026 (`gh api repos/<r>`), nove repo su dieci con un push dopo il 1 novembre.
- Uso vero: motore, estensioni e strumenti che altri mettono in produzione. La colonna «uso» viene dai README e dalla storia dei progetti, non da una misura nostra.
- Qualità riconosciuta: il codice del repo è citato come riferimento dai suoi stessi utenti (Supabase per i lint, Postgres per i test di regressione).
- Licenza permissiva. Esclusi `timescale/timescaledb` (licenza mista), `paradedb/paradedb` (AGPL), `fboulnois/pg_uuidv7` (MPL). Nei repo scelti non citiamo mai più di 15 righe e scriviamo la licenza sotto ogni esempio.

## 2. I dieci repo

| Cartella | Repo | Stelle | Ultimo push | Licenza | Uso | Perché è scuola |
|---|---|---|---|---|---|---|
| `postgres` | postgres/postgres | 23080 | 2026-12-04 | PostgreSQL | il database | I test di regressione (`src/test/regress/sql` con `expected/`) sono il modello di come si prova SQL. |
| `pgvector` | pgvector/pgvector | 23931 | 2026-12-04 | PostgreSQL | estensione offerta dai servizi Postgres gestiti | Script di aggiornamento da versione a versione e test con output atteso. |
| `supabase-postgres` | supabase/postgres | 1811 | 2026-12-04 | PostgreSQL | immagine Postgres di Supabase | 56 migrazioni con timestamp, `migrate:up` e `migrate:down`, test pgTAP su privilegi e schemi. |
| `splinter` | supabase/splinter | 295 | 2026-11-27 | PostgreSQL | il linter del database di Supabase | 31 controlli scritti come viste SQL, ognuno con un test che si annulla. Ha un `.sqlfluff`. |
| `pgroll` | xataio/pgroll | 6637 | 2026-11-14 | Apache-2.0 | migrazioni senza fermo, release 2026-09-08 | Crea gli indici con `CONCURRENTLY`, usa `NOT VALID`, ritenta su `lock_timeout`, riempie in lotti. |
| `graphile-worker` | graphile/worker | 2461 | 2026-12-02 | MIT | coda di lavori su Postgres | 20 migrazioni numerate, RLS su ogni tabella, vincoli e `timestamptz` ovunque. |
| `pgmq` | pgmq/pgmq | 5428 | 2026-11-18 | PostgreSQL | coda di messaggi su Postgres | Convenzione scritta sul `search_path`, test di sicurezza con un ruolo ostile, SQL dinamico con `format`. |
| `pgtap` | theory/pgtap | 1178 | 2026-09-27 | PostgreSQL (dal README) | libreria di test per Postgres | Test dentro una transazione che si annulla, funzioni `has_*` e `*_privs_are`. |
| `sqlfluff` | sqlfluff/sqlfluff | 10045 | 2026-12-04 | MIT | linter e formattatore SQL | Le regole di stile sono la lista ufficiale di cosa è «SQL scritto bene». Release 2026-12-03. |
| `strong-migrations` | ankane/strong_migrations | 4459 | 2026-11-29 | MIT | controllo delle migrazioni per Rails | Ogni operazione pericolosa ha un messaggio con la versione sicura. Il testo è la migliore lista di «come non si scrive». |

Riserve: `citusdata/pg_cron` (ultimo push 2026-09-08), `graphile/migrate`, `ankane/pgslice`, `sqitchers/sqitch`. Nota: sqlfluff e strong-migrations non hanno schemi propri. Li contiamo quando una regola è nelle loro regole o nei loro messaggi.

## 3. I pattern

### P1. Migrazioni a file, solo in avanti, con nome ordinato (6/10)

Una migrazione è un file nuovo. Non si riscrive uno già applicato.

Chi lo fa: `graphile-worker` (`000001.sql` ... `000020.sql`), `supabase-postgres` (56 file con timestamp, tutti con `migrate:up` e `migrate:down`), `pgmq`, `pgvector` e `pgtap` (un file per salto di versione, `vector--0.8.6--0.8.7.sql`), `pgroll` (migrazioni versionate con avvio, completamento e annullo).

I file che toccano righe o blocchi cominciano con una guardia. Questa migrazione prende i lock da sola e si ferma se ci sono lavori in corso.

**Esempio** `graphile-worker` `sql/000011.sql:1-11` (MIT)
```sql
--! breaking-change
lock table :GRAPHILE_WORKER_SCHEMA.jobs;
lock table :GRAPHILE_WORKER_SCHEMA.job_queues;

-- If there's any locked jobs, abort via division by zero
select 1/(case when exists (
  select 1
  from :GRAPHILE_WORKER_SCHEMA.jobs
  where locked_at is not null
  and locked_at > NOW() - interval '4 hours'
) then 0 else 1 end);
```

**Perché:** dopo il merge un file non cambia. Chi ha già applicato la versione vecchia non lo saprebbe.

### P2. I lock hanno un tempo e si ritenta (4/10)

Chi cambia uno schema vivo sa che aspetterà dei lock. Mette un `lock_timeout` e ritenta con attesa crescente, invece di bloccare tutti.

Chi lo fa: `pgroll` (ritenta ogni query su `lock_timeout`, 12 righe nei sorgenti), `strong-migrations` (47 righe, lo consiglia in ogni messaggio), `supabase-postgres` (`lock_timeout` di 8 secondi sul ruolo `authenticator`), `postgres` (test dei lock). `graphile-worker` fa `lock table` esplicito con guardia (P1).

**Esempio** `pgroll` `pkg/db/db.go:38-52` (Apache-2.0)
```go
	for {
		res, err := db.DB.ExecContext(ctx, query, args...)
		if err == nil {
			return res, nil
		}

		pqErr := &pq.Error{}
		if errors.As(err, &pqErr) && pqErr.Code == lockNotAvailableErrorCode {
			if err := sleepCtx(ctx, b.Duration()); err != nil {
				return nil, err
			}
			continue
		}

		return nil, err
```

**Esempio** `supabase-postgres` `migrations/db/migrations/20231130133139_set_lock_timeout_to_authenticator_role.sql:1-4` (PostgreSQL)
```sql
-- migrate:up
ALTER ROLE authenticator set lock_timeout to '8s';

-- migrate:down
```

**Perché:** un `ALTER TABLE` che aspetta un lock blocca anche tutte le query dietro di lui.

### P3. DDL che si può ripetere, dove serve (4/10)

Gli script di installazione e le funzioni usano `if not exists` e `create or replace`. Così lo stesso file si può rilanciare senza errore.

Chi lo fa (file con la forma idempotente sul totale della cartella di migrazioni): `pgtap` 19/20, `pgmq` 35/77, `supabase-postgres` 29/56, `graphile-worker` 6/20.

**Esempio** `pgmq` `pgmq-extension/sql/pgmq.sql:40-45` (PostgreSQL)
```sql
CREATE TABLE IF NOT EXISTS pgmq.meta (
    queue_name VARCHAR UNIQUE NOT NULL,
    is_partitioned BOOLEAN NOT NULL,
    is_unlogged BOOLEAN NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);
```

**Perché:** le installazioni fresche e quelle aggiornate devono arrivare allo stesso stato. `pgmq` scrive nei commenti che confronta l'output di `pg_dump` dei due percorsi.

### P4. Tempo con fuso, sempre (5/10)

Le colonne di data e ora sono `timestamptz`. Nessun `timestamp` senza fuso negli schemi propri. Contato con `grep`: 0 righe sbagliate in `graphile-worker`, `supabase-postgres`, `pgtap`; `pgmq` ha 4 righe, tutte commenti.

Chi lo fa: `graphile-worker` (38 righe giuste), `pgmq` (262), `supabase-postgres` (13), `pgtap`, `pgroll`.

**Esempio** `graphile-worker` `sql/000011.sql:56-60` (MIT)
```sql
  run_at timestamptz default now() not null,
  attempts smallint default 0 not null,
  max_attempts smallint default 25 not null constraint jobs_max_attempts_check check (max_attempts >= 1),
  last_error text,
  created_at timestamptz default now() not null,
```

**Perché:** un `timestamp` senza fuso cambia significato quando cambia il fuso del server o del client.

### P5. Chiavi e vincoli stanno nel database (5/10)

Chiave primaria con `generated always as identity`. Lunghezze e limiti con `check`. Nomi unici con `unique`. Chiavi esterne con `on delete`. Quando manca una chiave esterna per scelta, c'è un commento che dice il perché.

Chi lo fa: `graphile-worker` (identity e `check` nelle tabelle), `pgmq` (chiave esterna con `ON DELETE CASCADE`, `unique`), `pgroll` (stato con chiavi e `check`), `splinter` (i lint 0001 «chiave esterna senza indice» e 0004 «tabella senza chiave primaria» controllano la regola), `supabase-postgres` (tabelle `auth` con `CONSTRAINT users_pkey PRIMARY KEY`).

**Esempio** `graphile-worker` `sql/000011.sql:35-42` (MIT)
```sql
create table :GRAPHILE_WORKER_SCHEMA.job_queues (
  id int primary key generated always as identity,
  queue_name text not null unique check (length(queue_name) <= 128),
  locked_at timestamptz,
  locked_by text,
  is_available boolean generated always as ((locked_at is null)) stored not null
);
alter table :GRAPHILE_WORKER_SCHEMA.job_queues enable row level security;
```

**Perché:** un vincolo nel database vale per ogni client. Un controllo nel codice vale solo per quel codice.

### P6. Ogni funzione fissa il suo `search_path` (4/10)

Una funzione con privilegi, o che gira per conto di un altro ruolo, dichiara `set search_path`. Il valore sicuro è `pg_catalog, pg_temp`. `security definer` senza `search_path` è un difetto.

Chi lo fa: `supabase-postgres` (10 file su 11 con `security definer` hanno anche `search_path`; l'ultima migrazione, `20261016000001`, esiste solo per metterlo), `splinter` (lint 0011 trova le funzioni senza; 0010 e 0028 trovano viste e funzioni `security definer` esposte), `pgmq` (77 righe `SET search_path` in `pgmq.sql`, altrettante nel file di aggiornamento 1.13.0→1.13.1, e una convenzione scritta), `pgroll` (`pkg/state/init.sql`, due funzioni `security definer` con `search_path`). `pgtap` non lo fa: le sue funzioni di test non sono `security definer` e le poche righe `search_path` stanno nei test.

**Esempio** `pgmq` `pgmq-extension/sql/pgmq.sql:154-159` (PostgreSQL)
```sql
CREATE FUNCTION pgmq.acquire_queue_lock(queue_name TEXT)
RETURNS void AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('pgmq.queue_' || queue_name));
END;
$$ LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp;
```

**Esempio** `supabase-postgres` `migrations/db/migrations/20261016000001_search_path_for_supa_functions.sql:3-7` (PostgreSQL)
```sql
create or replace function extensions.grant_pg_graphql_access()
    returns event_trigger
    language plpgsql
    set search_path to pg_catalog, pg_temp
as $func$
```

**Perché:** senza il `search_path` fisso, chi chiama la funzione può mettere un oggetto suo con lo stesso nome e farlo eseguire con i tuoi privilegi.

### P7. RLS accesa su ogni tabella esposta, con un lint che lo controlla (4/10)

Dopo ogni `create table` di uno schema raggiungibile dall'esterno c'è `enable row level security`. Un controllo automatico cerca le tabelle che l'hanno dimenticata.

Chi lo fa: `graphile-worker` (6 righe `enable row level security` in `sql/`, una per tabella creata; 4 tabelle nello schema finale), `splinter` (12 lint e 10 test che nominano RLS o policy), `postgres` (7 file di regressione con `row level security`, il principale `rowsecurity.sql` con 112 `create policy`), `pgroll` (1 test di integrazione, `pkg/roll/execute_test.go`, e 1 punto in `execute.go`).

**Esempio** `graphile-worker` `sql/000011.sql:44-48` (MIT)
```sql
create table :GRAPHILE_WORKER_SCHEMA.tasks (
  id int primary key generated always as identity,
  identifier text not null unique check (length(identifier) <= 128)
);
alter table :GRAPHILE_WORKER_SCHEMA.tasks enable row level security;
```

**Perché:** una tabella senza RLS in uno schema esposto è leggibile da chiunque abbia il ruolo.

### P8. I commenti dicono il perché (4/10)

Nei file SQL i commenti spiegano un rischio, un compromesso o un ordine obbligato. Non ripetono il nome della colonna. Per gli oggetti del catalogo si usa anche `COMMENT ON`, che resta nel database.

Chi lo fa (almeno 4 righe di commento SQL `--` con `because`, `required`, `intentionally` o `race`, nei file `.sql` fuori da `test/`): `postgres` 71, `pgmq` 14, `graphile-worker` 8, `splinter` 4. Sotto la soglia: `supabase-postgres` 3, `pgtap` 1. `COMMENT ON` in file `.sql` fuori da `test/`: `pgvector` 299, `postgres` 57, `supabase-postgres` 49.

**Esempio** `pgmq` `pgmq-extension/sql/pgmq.sql:139-149` (PostgreSQL)
```sql
-- Convention: functions below are SECURITY INVOKER and pin
-- `SET search_path = pg_catalog, pg_temp` so that unqualified references to
-- built-in functions, operators, casts and types (and the dynamic SQL these
-- functions run) resolve against a fixed, non-caller-controlled path rather
-- than the caller's search_path. Keep this clause on any new function, and on
-- the notify_queue_listeners trigger function, which runs implicitly under the
-- inserting role's search_path. The two public partition wrappers are the
-- exception: their pinned internal implementations call pg_partman, which
-- changes the session search_path; the wrappers restore the caller's path.
-- Internal calls into pgmq also use exact argument types to prevent an
-- attacker-created overload in pgmq from winning. See the security tests.
```

**Esempio** `graphile-worker` `sql/000011.sql:52-52` (MIT)
```sql
  job_queue_id int null, -- not adding 'references' to eke out more performance
```

**Esempio** `supabase-postgres` `migrations/db/init-scripts/00000000000001-auth-schema.sql:33-33` (PostgreSQL)
```sql
comment on table auth.users is 'Auth: Stores user login data within a secure schema.';
```

### P9. I test SQL girano su un Postgres vero e si annullano (6/10)

Un test è un file `.sql` con un'attesa. Prima crea quello che gli serve, poi guarda il risultato e alla fine fa `rollback`, così il database resta com'era. Dove manca un file di output, il test usa funzioni di asserzione (pgTAP).

Chi lo fa: `splinter` (31 test su 31 con `begin` e `rollback`, più `expected/*.out`), `pgtap` (37/37 con `rollback`), `supabase-postgres` (30 su 39 con `rollback`, pgTAP su privilegi e schemi), `postgres` (245 file in `src/test/regress/sql`, 80 con `rollback`, tutti con `expected/`), `pgvector` (`test/sql` con `test/expected`), `pgmq` (`test/sql` con `test/expected`). Anche `graphile-worker` e `pgroll` provano contro un database vero, con jest e con Go.

**Esempio** `splinter` `test/sql/0008_rls_enabled_no_policy.sql:1-19` (PostgreSQL)
```sql
begin;
  set local search_path = '';
  create table public.blog(
    id int primary key
  );
  alter table public.blog enable row level security;
  -- 1 issue
  select * from lint."0008_rls_enabled_no_policy";
  -- resolve the issue
  create policy none_shall_pass on public.blog
  for select
  using (false);
  -- 0 issue
  select * from lint."0008_rls_enabled_no_policy";
```

**Perché:** il test mostra prima il difetto, poi la correzione, poi che sparisce. Chi lo legge impara la regola.

### P10. SQL dinamico con `format` e parametri, mai concatenato (4/10)

Gli identificatori passano da `%I` o da `QuoteIdentifier`, i valori da `%L` o da `$1`. Una stringa che arriva da fuori non si incolla mai nella query.

Chi lo fa: `pgmq` (le query sulle code usano `FORMAT` con `%I` e `%L`; restano tre `EXECUTE` con `||` nella funzione di partizionamento, `pgmq-extension/sql/pgmq.sql:1736`, `:1747` e `:1748`: il nome della tabella arriva dal chiamante, passa da un controllo dei caratteri ma non è sempre quotato con `%I`), `pgroll` (`pq.QuoteIdentifier` in `pkg/backfill/trigger.go` e query con `$1`), `graphile-worker` (`$1::text` in `src/sql/getJobs.ts`), `postgres` (i test di `format`).

**Esempio** `pgmq` `pgmq-extension/sql/pgmq.sql:386-399` (PostgreSQL)
```sql
    sql := FORMAT(
        $QUERY$
        WITH cte AS
        (
            SELECT msg_id
            FROM pgmq.%I
            WHERE vt <= clock_timestamp() AND CASE
                WHEN %L != '{}'::jsonb THEN (message @> %2$L)::integer
                ELSE 1
            END = 1
            ORDER BY msg_id ASC
            LIMIT $1
            FOR UPDATE SKIP LOCKED
        )
```

**Perché:** è l'unico modo che non lascia spazio all'iniezione. `pgmq` non è un esempio perfetto: le tre righe di partizionamento concatenano un nome che arriva dal chiamante. La regola per noi non cambia: i valori esterni passano da `%L` o `$1`, gli identificatori da `%I`.

### P11. Le operazioni lente hanno una versione sicura scritta (3/10)

Per ogni operazione che blocca scrive nello strumento o nei test la forma che non blocca. Gli indici si creano con `CONCURRENTLY`, i vincoli con `NOT VALID` e poi `VALIDATE`, i riempimenti a lotti.

Chi lo fa: `strong-migrations` (è il suo mestiere, `add_index`, `add_foreign_key`, `add_check_constraint`), `pgroll` (indici `CONCURRENTLY` in `op_create_index.go`, `NOT VALID` in `constraints.go`, riempimento in lotti da 1000), `postgres` (test di `VALIDATE CONSTRAINT`, 49 righe). Solo tre repo: lo teniamo, ma sappi che il resto dei repo non lo mostra (sono estensioni e code, non cambiano tabelle degli utenti).

**Esempio** `strong-migrations` `lib/strong_migrations/error_messages.rb:251-265` (MIT)
```ruby
"Adding a foreign key blocks writes on both tables. Instead,
add the foreign key without validating existing rows,
then validate them in a separate migration.

class %{migration_name} < ActiveRecord::Migration%{migration_suffix}
  def change
    %{add_foreign_key_code}
  end
end

class Validate%{migration_name} < ActiveRecord::Migration%{migration_suffix}
  def change
    %{validate_foreign_key_code}
  end
end",
```

**Esempio** `pgroll` `pkg/migrations/constraints.go:186-191` (Apache-2.0)
```go
func (w *ConstraintSQLWriter) addNotValid() string {
	if w.SkipValidation {
		return " NOT VALID"
	}
	return ""
}
```

**Esempio** `pgroll` `pkg/backfill/config.go:15-18` (Apache-2.0)
```go
const (
	DefaultBatchSize int           = 1000
	DefaultDelay     time.Duration = 0
)
```

**Perché:** `ADD FOREIGN KEY` e `CREATE INDEX` normali bloccano le scritture sull'intera tabella mentre scorrono le righe.

### Osservazioni sotto soglia (meno di 3/10, non sono regole)

- **Maiuscole e minuscole.** Nessun accordo. Minuscolo: `supabase-postgres`, `splinter`, `graphile-worker`. Maiuscolo: `pgvector`, `pgmq`, `pgtap`, `postgres`. Solo `splinter` lo fa rispettare con un `.sqlfluff` (`capitalisation_policy = lower` per parole chiave, letterali e tipi, rientro di 4 spazi). Regola nostra: una sola scelta per repo, scritta in un file di configurazione.
- **Test di sicurezza con un ruolo ostile.** Solo `pgmq`: crea un ruolo che mette funzioni con lo stesso nome nello schema `public` e controlla che nessuna parta (`test/sql/security_search_path.sql`). Da copiare per ogni funzione con privilegi.
- **Controlli come dati.** Solo `splinter` scrive ogni lint come vista con le stesse colonne (`name`, `title`, `level`, `facing`, `categories`, `description`, `detail`, `remediation`, `metadata`, `cache_key`).
- **pgTAP.** Lo usano `pgtap` stesso e `supabase-postgres`. Gli altri provano con output atteso.

## 4. Anti-pattern: come non si scrive

Tutti gli esempi di questa sezione sono **nostri, non da un repo**. Il motivo di ogni regola viene dai pattern sopra e, dove c'è, dal lint di `splinter` che la trova.

**A1. Tempo senza fuso, chiave `serial`, testo con limite inventato.** Esempio nostro, non da un repo.

Come non si scrive:
```sql
create table orders (
  id serial primary key,
  created_at timestamp default now(),
  note varchar(255)
);
```
Come si scrive (P4, P5):
```sql
create table orders (
  id bigint primary key generated always as identity,
  created_at timestamptz not null default now(),
  note text check (length(note) <= 2000)
);
alter table orders enable row level security;
```

**A2. `security definer` senza `search_path`.** Il lint 0011 di `splinter` la trova. Esempio nostro, non da un repo.

Come non si scrive:
```sql
create function app.close_order(p_id bigint) returns void
language plpgsql security definer as $$
begin update orders set closed = true where id = p_id; end $$;
```
Come si scrive (P6):
```sql
create function app.close_order(p_id bigint) returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp as $$
begin update public.orders set closed = true where id = p_id; end $$;
revoke execute on function app.close_order(bigint) from public;
```

**A3. Tabella in uno schema esposto senza RLS.** Lint 0013. Esempio nostro, non da un repo.

Come non si scrive:
```sql
create table public.notes (id bigint primary key, body text);
```
Come si scrive (P7):
```sql
create table public.notes (id bigint primary key, body text);
alter table public.notes enable row level security;
create policy notes_owner on public.notes for select using (owner_id = (select auth.uid()));
```

**A4. Indice normale su una tabella viva.** Esempio nostro, non da un repo.

Come non si scrive:
```sql
create index orders_customer_idx on orders (customer_id);
```
Come si scrive (P11, in un file senza transazione):
```sql
create index concurrently if not exists orders_customer_idx on orders (customer_id);
```

**A5. Chiave esterna che scorre tutta la tabella subito.** Esempio nostro, non da un repo.

Come non si scrive:
```sql
alter table orders add constraint orders_customer_fk
  foreign key (customer_id) references customers (id);
```
Come si scrive (P2, P11):
```sql
set local lock_timeout = '3s';
alter table orders add constraint orders_customer_fk
  foreign key (customer_id) references customers (id) not valid;
-- next migration
alter table orders validate constraint orders_customer_fk;
create index concurrently orders_customer_idx on orders (customer_id);
```

**A6. Chiave esterna senza indice che la copre.** Lint 0001. Esempio nostro, non da un repo.

Come non si scrive: `references customers (id)` e nessun indice su `customer_id`. Ogni `delete` su `customers` scorre tutta `orders`.
Come si scrive: l'indice dell'esempio A5, nella stessa serie di migrazioni.

**A7. SQL dinamico incollato a mano.** Esempio nostro, non da un repo.

Come non si scrive:
```sql
execute 'select * from ' || p_table || ' where name = ''' || p_name || '''';
```
Come si scrive (P10):
```sql
execute format('select * from %I where name = %L', p_table, p_name);
```

**A8. Migrazione già applicata che si riscrive.** Esempio nostro, non da un repo. Come non si scrive: aprire `20261001_orders.sql` dopo il merge e cambiare una colonna. Come si scrive (P1): un file nuovo, `20261008_orders_note_text.sql`, con la correzione e il suo `migrate:down`.

**A9. Policy che non filtra niente o che rivaluta per riga.** Lint 0024 e 0003. Esempio nostro, non da un repo.

Come non si scrive:
```sql
create policy anyone_updates on public.notes for update using (true);
create policy mine on public.notes for select using (owner_id = auth.uid());
```
Come si scrive:
```sql
create policy mine on public.notes for select using (owner_id = (select auth.uid()));
```

**A10. Estensione nello schema `public`.** Lint 0014. Esempio nostro, non da un repo.

Come non si scrive: `create extension pg_trgm;` senza schema. Come si scrive: `create extension pg_trgm with schema extensions;`.

## 5. Controlli automatici proposti

Tutti si possono fare con `grep`, `awk`, `psql` su un Postgres di prova, o con gli script già nel repo. Nessuna dipendenza nuova è installata. Dove serve uno strumento che non c'è, la riga lo dice.

| Codice | Cosa misura | Strumento | Soglia | Dove gira |
|---|---|---|---|---|
| PG-01 | Una migrazione già nel ramo principale non cambia (`git diff --name-status origin/main -- <cartella migrazioni>` non mostra `M` o `D`) | `git` e `grep` | 0 file cambiati | pre-commit e gate |
| PG-02 | Niente `timestamp` senza fuso, `serial`, `bigserial`, `money`, `char(n)` nelle migrazioni nuove | `grep -E` sui file aggiunti | 0 righe | pre-commit e gate |
| PG-03 | `create index` su tabella esistente senza `concurrently` (e nessun `concurrently` dentro una transazione) | `grep` e `awk` per file | 0 righe, salvo il commento `-- safe: new table` | gate |
| PG-04 | `add constraint ... foreign key` o `check` senza `not valid` su tabella esistente, e `validate constraint` in un file separato | `grep` | 0 righe, salvo `-- safe: new table` | gate |
| PG-05 | Operazioni a rischio (`drop column`, `rename`, `alter column ... type`, `add column ... not null default` con default volatile) nominate in un commento `-- reviewed:` | `grep` | 0 senza commento | gate e revisione |
| PG-06 | Ogni funzione `security definer` ha `set search_path` | `awk` sui file; su DB di prova la query del lint 0011 di splinter | 0 funzioni | gate; il lint di splinter è una proposta, serve via libera per copiarlo |
| PG-07 | Ogni `create table` in uno schema esposto ha `enable row level security` nello stesso file; su DB di prova `pg_class.relrowsecurity` | `awk` e `psql` | 0 tabelle | gate |
| PG-08 | Ogni chiave esterna ha un indice (lint 0001), ogni tabella ha una chiave primaria (lint 0004) | query su `pg_catalog` in `psql` su DB di prova | 0 righe | gate |
| PG-09 | Ogni migrazione nuova ha un test SQL che finisce con `rollback` | script che confronta i nomi dei file | 100% | gate |
| PG-10 | Le migrazioni si applicano da zero e il risultato di `pg_dump --schema-only` è uguale a quello dell'aggiornamento dalla versione precedente (come fa `pgmq`) | `psql`, `pg_dump`, `diff` su DB di prova | diff vuoto | gate prima del rilascio |
| PG-11 | Le migrazioni che bloccano righe cominciano con `set local lock_timeout` | `grep` | 100% | gate |
| PG-12 | Nessun `execute` con `||` su valori esterni; un identificatore interno concatenato si annota con `-- safe: <motivo>` | `grep -E 'execute .*\|\|'` | 0 righe senza `-- safe:` | pre-commit |
| PG-13 | Ogni tabella nuova nello schema pubblico ha `comment on table` | `grep` | avviso, poi 100% | revisione |
| PG-14 | Le parole chiave SQL seguono una sola convenzione per repo, in un file `.sqlfluff` | `sqlfluff lint` (proposta, serve via libera: non è installato) | 0 errori | CI, solo dopo il via libera |

## 6. Dove leggere i file veri

Cartelle locali di studio: `~/.cache/scuola-repo/<cartella>` (sola lettura, mai eseguite). I link ai repo sono nella tabella del punto 2.
