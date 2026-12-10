# 0007: CLI launch profiles

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

Kepler runs other people's CLIs. Two of them can reach the same model through a different endpoint,
and the difference between them is not a feature of Kepler: it is the flag the model goes through and
the environment the session runs with. Every time that difference was encoded as a provider inside the
runtime, the runtime learned a vendor it should not know.

## Decision

1. Kepler lancia le CLI con un profilo (flag del modello + ambiente della sessione); un endpoint
   compatibile si aggiunge con un profilo.
2. Il profilo tiene il nome del segreto, mai il valore. La chiave sta nell'ambiente della sessione,
   letta dal runner al momento del lancio: non viene scritta in un file, non entra nel database, non
   finisce nei log.
3. Un profilo che non trova il segreto che nomina fallisce prima di avviare la CLI. Una CLI avviata
   senza chiave fallisce dopo, e il suo errore incolpa il modello.

## Piano

1. Il modello passa da un flag dichiarato nel profilo, non da un campo fisso del ruolo.
2. Profili di lancio nel runner, con test su una CLI finta che stampa il suo ambiente.
3. `agent.start` di Herdr accetta una mappa di ambiente, così il profilo vale anche per i processi che
   nascono dentro un pane e non solo per quelli che il runner avvia da sé.

Il passo 2 è chiuso da `crates/runner/src/profile.rs` e dai suoi test. Il passo 3 è aperto: la richiesta
di `agent.start` porta oggi `name`, `kind`, `pane_id` e `args`, e inventare un campo che il socket non
conosce romperebbe il percorso che funziona.

## Conseguenze

- `LaunchProfile` in `crates/runner/src/profile.rs`: `model`, `model_flag`, `env`.
- `env` è una mappa di variabile a `EnvValue`, che in configurazione si scrive come stringa per un
  valore letterale e come `secret: NOME` per una chiave.
- `RoleConfig.profile` è opzionale: un ruolo configurato prima di questa decisione continua a usare il
  suo `model`.
- Il runner non nomina alcun fornitore. Un endpoint nuovo è un file di configurazione, non un ramo di
  codice.
