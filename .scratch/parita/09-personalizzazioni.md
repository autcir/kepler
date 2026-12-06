# Ondata 9: Personalizzazioni con Marketplace e Installati

## Obiettivo
Una pagina «Personalizzazioni» con titolo 18/28, selettore a pillola «Marketplace / Installati» in alto a destra, ricerca larga e, sotto, una card in evidenza e le sezioni (Skill, Server MCP, Estensioni dell'editor, Temi, Verticali). Ogni elemento ha icona, nome, descrizione di una riga e «+» per aggiungerlo. Installati mostra solo quello che c'è, con Gestisci e Togli.

## File da toccare
- `src/renderer/src/command-center/components/SkillsMarketplaceView.tsx`
- `src/renderer/src/command-center/views/McpCatalog.tsx`
- `src/renderer/src/command-center/views/OpenVsxCatalog.tsx`
- `src/renderer/src/command-center/skillCatalog.ts`
- `src/shared/storeCatalog.ts`
- `src/renderer/src/command-center/commandCenter.css`

## Cosa fare
1. Una sola pagina che contiene le tre viste di oggi come sezioni.
2. Selettore a pillola: fondo bianco 1,5%, bordo bianco 6%, voce attiva bianco 7,5%, altezza 32 con area di tocco 44.
3. Card in evidenza larga quanto il contenuto, alta circa 248, immagine a sinistra fatta con il marchio di Kepler (nessun logo di terzi), testo a destra.
4. Le icone dei server e delle skill vengono dal catalogo o sono iniziali in un cerchio: nessuna immagine di terzi copiata.
5. «+» installa con le funzioni di oggi; un elemento già installato mostra «Installato» con il segno di spunta.

## Criteri verificabili
- P9-1: la ricerca filtra tutte le sezioni insieme (test).
- P9-2: «Installati» mostra lo stesso numero di elementi che le tre viste di oggi mostrano come installati.
- P9-3: nessuna immagine nuova nel repo con un logo di terzi (`git diff --stat` dell'esito).
- P9-4: a 390x844 le sezioni vanno su una colonna senza scorrimento orizzontale.
