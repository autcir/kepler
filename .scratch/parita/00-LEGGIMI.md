# Ticket della parità con Antigravity 2

Un ticket per ondata. Prima di iniziare leggi `docs/PARITA-ANTIGRAVITY-2026-12-06.md`: ha le tabelle delle funzioni e dei gettoni misurati che i ticket citano.

Regole valide per tutti i ticket:

- Lavora su un ramo `lavoro/parita-NN-nome` nato da `origin/main`, in un worktree tuo. Commit solo dei file del ticket con `git add <file>`.
- Prima di cambiare una schermata, fai una foto a 1440x900 e a 390x844. Dopo, rifai le stesse foto e scrivi nell'esito l'elenco di cosa c'era e cosa c'è ancora. Nessuna funzione esistente sparisce.
- Niente loghi, icone, nomi o immagini di Google. Usa i temi di `src/renderer/src/command-center/themes.ts`, il marchio in `docs/brand/` e le icone già importate nel repo.
- Codice, nomi e commenti in inglese. Testi per le persone corti, con la sola maiuscola iniziale.
- Bersagli da almeno 44x44 px, focus visibile, contrasto AAA dove si può, animazioni spente con `prefers-reduced-motion`.
- Nessuna dipendenza nuova.
- Prove prima di chiudere: `pnpm typecheck`, `pnpm test` (solo i file toccati più quelli che li importano), e una prova nel browser senza finestre su una istanza locale con archivio nuovo.
- Esito in `docs/esiti/parita-NN-nome.md` con criteri, prove e foto descritte.

Ordine: 01 e 02 prima di tutto il resto. Poi 03-10 in parallelo solo se i file dichiarati non si sovrappongono.
