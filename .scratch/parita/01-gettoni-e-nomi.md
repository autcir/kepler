# Ondata 1: gettoni nuovi e nomi di Google fuori dal codice

## Obiettivo
Kepler usa una sola scala di gettoni (testo, raggi, spaziature, ombre, durate) con le proporzioni misurate su Antigravity e i colori del tema di Kepler. Nel codice non resta nessun nome di Google. I quattro difetti visivi elencati nel documento di parità sono corretti.

## File da toccare
- `src/renderer/src/command-center/commandCenter.css`
- `src/renderer/src/command-center/keplerIde.css`
- `src/renderer/src/command-center/themes.ts`
- `src/renderer/src/command-center/uiPrimitives.ts`
- `src/renderer/src/command-center/components/AntigravityThreadView.tsx` (rinomina in `ThreadView.tsx`)
- `src/renderer/src/command-center/views/AntigravityComposer.tsx` (rinomina in `Composer.tsx`)
- `src/shared/storeCatalog.ts` (solo `BUILTIN_DYNAMIC_MODELS`)
- chi importa i due componenti (cerca con `grep -rn "AntigravityThreadView\|AntigravityComposer" src`)
- `src/renderer/src/command-center/components/KeplerLeftSidebar.tsx` (allineamento delle etichette)
- il componente del riquadro «Host workspace controls are available on the local Kepler server.» (cerca il testo)
- `src/renderer/src/command-center/views/AgentManagerInspector.tsx` (intestazione dell'artefatto)

## Cosa fare
1. Aggiungi in testa a `commandCenter.css` le variabili `--kp-text-12`, `--kp-text-14`, `--kp-text-16`, `--kp-text-18`, `--kp-text-20` (con altezze 16, 20, 24, 28, 28), `--kp-radius-4/8/12/20/24/pill`, `--kp-space-2/4/6/8/12/16/24/32`, `--kp-shadow-composer`, `--kp-shadow-menu`, `--kp-shadow-dialog`, `--kp-dur-fast` 150 ms, `--kp-dur-panel` 200 ms, `--kp-dur-enter` 500 ms, `--kp-ease-standard` `cubic-bezier(0.4,0,0.2,1)`, `--kp-ease-enter` `cubic-bezier(0.16,1,0.3,1)`. Valori delle ombre: copia le geometrie del documento di parità, con i colori presi dal tema attivo.
2. Sostituisci nei due CSS le dimensioni a mezzo pixel (11,5, 12,5, 13) e le durate 110-140 ms con i gettoni. Usa sempre `var(--kp-...)`, mai valori scritti a mano.
3. Rinomina i temi `antigravity-dark` e `antigravity-light` in `kepler-carbon` e `kepler-paper`, con nomi visibili «Carbon» e «Paper». Tieni una migrazione: un id vecchio salvato in `localStorage` diventa quello nuovo. La famiglia `'Antigravity'` diventa `'Kepler'`.
4. Rinomina i componenti e le classi `ag-*` e `kp-ag-*` in `kp-*` (senza `ag`).
5. `BUILTIN_DYNAMIC_MODELS`: il primo elemento diventa `{ id: 'auto', label: 'Automatico', provider: 'Banco', ... }`; i modelli Claude (Opus, Sonnet, Haiku) seguono. Nessun modello Google come predefinito.
6. Barra laterale: icona ed etichetta a sinistra, conteggio a destra.
7. Il riquadro dell'host si chiude da solo dopo 6 secondi e non torna nella stessa sessione.
8. Intestazione dell'artefatto: nome del file su una riga con taglio a ellissi, «v1 di 1» su una riga, pulsanti a destra.

## Criteri verificabili
- P1-1: `grep -rni "antigravity" src/renderer src/shared` non trova nulla.
- P1-2: `grep -rnE "font-size: 1[123]\.5px|transition[^;]*(110|120|130|140)ms" src/renderer/src/command-center/*.css` non trova nulla.
- P1-3: un test vitest legge `themes.ts` e prova che l'id `antigravity-dark` salvato diventa `kepler-carbon`.
- P1-4: il menu del modello mostra «Automatico» in cima, verificato con un test sul componente.
- P1-5: a 1440x900 le etichette della barra laterale iniziano a meno di 16 px dalla loro icona (misura con `getBoundingClientRect`).
- P1-6: a 390x844 nessuno scorrimento orizzontale.
- P1-7: `pnpm typecheck` e i test toccati verdi.
