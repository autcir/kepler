# Scuola del codice: TypeScript, Next e React (frontend)

Questa pagina insegna agli agenti a scrivere TypeScript come i repo che fanno scuola. Ogni regola nasce da un conteggio fatto sul codice vero di 10 repo, scaricati il 4/12/2026 in `~/.cache/scuola-repo/` (solo lettura, mai eseguiti). Un pattern c'è solo se almeno 3 repo su 10 lo usano. Accanto a ogni pattern trovi «N/10» e i nomi.

La versione corta per gli agenti è `skills/scuola-typescript-next-react/SKILL.md`. Gli esempi sono copiati parola per parola dai file e controllati da `scripts/scuola/verifica-esempi.py`.

## 1. Come abbiamo scelto

- **Manutenzione nel 2026.** Ultimo push da `gh api repos/<r>` e ultima release. Tutti e 10 hanno un push tra il 2 e il 4 dicembre 2026.
- **Uso in produzione.** Sono librerie e framework che altri mettono in produzione, più un framework applicativo in produzione (Payload) con 1934 file TypeScript nei pacchetti `payload`, `ui` e `next`.
- **Qualità riconosciuta.** Test dei tipi, controlli di pacchetto in CI, regole scritte per chi contribuisce (`AGENTS.md`, `CONTRIBUTING.md`). Non abbiamo scelto per stelle.
- **Licenza.** Tutti e 10 sono MIT. Possiamo citare righe brevi con la licenza accanto. Esclusi i repo AGPL, GPL e MPL.
- **Copertura.** Un repo per ruolo: framework (Next.js, React Router, TanStack Router), dati (TanStack Query), validazione e API (Zod, tRPC), componenti (Radix, shadcn/ui), stato (Zustand), app di produzione (Payload).

## 2. I 10 repo

Le 10 righe sono quelle studiate. «Uso» dice che tipo di codice è. «Perché è scuola» è un fatto misurato da noi.

| Repo (cartella) | Stelle | Ultimo push | Ultima release | Licenza | Uso | Perché è scuola |
|---|---|---|---|---|---|---|
| vercel/next.js (`nextjs`) | 143.964 | 4/12/2026 | v16.5.0 (2/12) | MIT | framework React in produzione ovunque | `switch` esaustivi: 165 `satisfies never` o simili, 2441 `import type` nel pacchetto `next`; `packages/next` è `strict` |
| TanStack/query (`tanstack-query`) | 50.832 | 4/12/2026 | 23/11/2026 | MIT | dati asincroni nei frontend React, Vue, Solid, Svelte, Angular | 26 pacchetti pubblici, tutti con `exports` e `files`, 3496 test dei tipi, `knip`, `size-limit`, `publint`, `attw` in CI |
| TanStack/router (`tanstack-router`) | 15.452 | 4/12/2026 | 28/11/2026 | MIT | router e framework Start | 41 pacchetti, 2881 test dei tipi, mediana file di 48 righe, `knip` |
| shadcn-ui/ui (`shadcn-ui`) | 129.975 | 4/12/2026 | shadcn@4.24.1 (4/12) | MIT | CLI e registro di componenti copiati nei progetti | Zod sulle opzioni dei comandi, 0,1 `any` ogni 1000 righe, 646 test a istantanea |
| radix-ui/primitives (`radix-primitives`) | 19.805 | 4/12/2026 | tag 1.6.7 (nessuna release GitHub) | MIT | componenti accessibili senza stile | un pacchetto per componente (63), `Props` esportate, 522 usi di `ref`, test con controllo di accessibilità, `AGENTS.md` con regole di stile |
| colinhacks/zod (`zod`) | 44.617 | 2/12/2026 | v4.6.7 (12/10) | MIT | validazione con schema, tipi dedotti | `strict` più `exactOptionalPropertyTypes`, 724 test dei tipi, `madge` contro i cicli, regole su commenti brevi |
| pmndrs/zustand (`zustand`) | 59.192 | 2/12/2026 | v5.1.0 (6/11) | MIT | stato per React | 1765 righe in tutto, `isolatedDeclarations` e `verbatimModuleSyntax`, nucleo senza React più adattatore di 64 righe |
| remix-run/react-router (`react-router`) | 56.661 | 4/12/2026 | react-router@8.5.3 (24/11) | MIT | router e framework full-stack | 10 pacchetti, `verbatimModuleSyntax` e `erasableSyntaxOnly`, 352 `@param` nella documentazione del codice |
| payloadcms/payload (`payload`) | 46.137 | 4/12/2026 | v3.94.2 (24/11) | MIT | CMS e framework applicativo su Next, in produzione | 210.014 righe TypeScript con 1,3 `any` ogni 1000, `noUncheckedIndexedAccess`, 45 pacchetti core più adattatori |
| trpc/trpc (`trpc`) | 41.022 | 4/12/2026 | v11.36.3 (4/12) | MIT | API con tipi condivisi tra server e client | lint con `no-floating-promises`, `switch-exhaustiveness-check`, `consistent-type-imports`, `no-non-null-assertion` come errori |

Studiato e lasciato fuori dai conteggi per tenerne 10: `react-hook-form/react-hook-form` (44.934 stelle, push 4/12/2026, MIT, usa Jest, un solo pacchetto). Esclusi, con il motivo: `facebook/react` (il codice è JavaScript con Flow, non TypeScript), `vercel/swr` (ultimo push 16/10/2026), `t3-oss/create-t3-app` (fermo da 12/2025), `documenso/documenso` e `openstatusHQ/openstatus` (AGPL, non si cita codice), `microsoft/TypeScript` (ora scritto in Go) e `microsoft/vscode` (app troppo grande per studiarla in una sera). Candidati da studiare in un secondo giro: `vitest-dev/vitest`, `TanStack/table`, `honojs/hono`, `typescript-eslint/typescript-eslint`.

Una nota su Next.js: il `tsconfig.json` alla radice del repo ha `"strict": false` per i test. Il pacchetto `packages/next/tsconfig.json` ha `"strict": true`. Contiamo il pacchetto.

## 3. Come abbiamo contato

Tutti i numeri vengono da script che leggono i file senza eseguirli. Si contano solo i file di produzione: niente test, niente `.d.ts`, niente fixture, niente `node_modules`, niente codice compilato. Le espressioni regolari sono approssimate, quindi i numeri sono ordini di grandezza e non verità fiscali.

| Repo | File | Righe | Mediana file | 90° percentile | `any` / 1000 righe | `@ts-ignore` | `@ts-expect-error` | `!` / 1000 righe |
|---|---|---|---|---|---|---|---|---|
| nextjs | 1577 | 304.385 | 64 | 442 | 5,5 | 61 | 100 | 0,5 |
| tanstack-query | 307 | 55.277 | 104 | 391 | 5,3 | 0 | 15 | 0,3 |
| tanstack-router | 628 | 95.068 | 48 | 344 | 7,5 | 4 | 1 | 0,9 |
| shadcn-ui | 81 | 15.306 | 127 | 438 | 0,1 | 0 | 0 | 0,1 |
| radix-primitives | 160 | 25.594 | 24 | 532 | 3,1 | 0 | 28 | 0,6 |
| zod | 134 | 39.008 | 123 | 341 | 20,4 | 16 | 0 | 0,5 |
| zustand | 15 | 1765 | 65 | 402 | 17,5 | 0 | 0 | 0 |
| react-router | 76 | 36.163 | 102 | 1057 | 3,5 | 4 | 24 | 0,5 |
| payload | 1934 | 210.014 | 57 | 258 | 1,3 | 2 | 77 | 0,9 |
| trpc | 196 | 35.868 | 114 | 357 | 7,2 | 5 | 9 | 0,3 |

Cosa dice la tabella: la mediana di un file è tra 24 e 127 righe in tutti e 10. Il `!` (non null) è sotto 1 ogni 1000 righe in tutti e 10. `@ts-ignore` è al massimo 0,2 ogni 1000 righe in tutti e 10. `any` però c'è: da 0,1 a 20 ogni 1000 righe. Nelle librerie con tipi complessi (Zod, Zustand, TanStack) sta dentro i tipi e le firme. Nel codice applicativo (Payload, shadcn) è sotto 1,4. Non è vero che «i migliori non usano `any`»: lo isolano.

## 4. I pattern

Ogni pattern ha una regola in una frase, il conteggio, un esempio vero e il perché.

### P1. La superficie pubblica è un elenco scritto a mano

**Regola.** Un pacchetto esporta solo ciò che elenchi in `index.ts`, con nome, e i tipi con `export type`. Il resto resta interno. Nel `package.json` stanno `exports`, `files` e `sideEffects: false`.

**Quanti.** Indice con elenco nominato (più righe `export {` che `export *`): 8/10, cioè nextjs, tanstack-query, tanstack-router, shadcn-ui, radix-primitives, zod, payload, trpc. `sideEffects: false` in almeno un pacchetto pubblico: 9/10 (tutti tranne Next.js). `exports` e `files` nei pacchetti pubblici: query, router, shadcn, zod, react-router, payload, trpc.

**Esempio**: `tanstack-query` `packages/query-core/src/index.ts:3-12` (MIT)

```ts
export { focusManager } from './focusManager'
export type { FocusManager } from './focusManager'
export { environmentManager } from './environmentManager'
export {
  defaultShouldDehydrateMutation,
  defaultShouldDehydrateQuery,
  dehydrate,
  dehydrateQuery,
  hydrate,
} from './hydration'
```

**Esempio**: `tanstack-query` `packages/query-core/package.json:52-57` (MIT)

```json
  "sideEffects": false,
  "files": [
    "build",
    "src",
    "!src/__tests__"
  ],
```

**Perché.** Un nome in più nell'elenco è una scelta visibile in una revisione. Con `export *` un file interno diventa API senza che nessuno lo decida. `sideEffects: false` e `files` tengono piccolo il pacchetto di chi lo importa e fuori i test.

### P2. Un nucleo senza framework e un adattatore sottile

**Regola.** La logica vive in un modulo che non importa React. L'hook o il componente React sono un adattatore di poche righe.

**Quanti.** 6/10: tanstack-query (`query-core` più `react-query`), tanstack-router (`router-core`), zustand (`vanilla.ts` più `react.ts`), trpc (`server`, `client`, `react-query`), zod (`core`, `classic`, `mini`), payload (nucleo più `db-*` e `storage-*`).

**Esempio**: `zustand` `src/react.ts:26-37` (MIT)

```ts
export function useStore<TState, StateSlice>(
  api: ReadonlyStoreApi<TState>,
  selector: (state: TState) => StateSlice = identity as any,
) {
  const slice = React.useSyncExternalStore(
    api.subscribe,
    React.useCallback(() => selector(api.getState()), [api, selector]),
    () => selector(api.getInitialState()),
  )
  React.useDebugValue(slice)
  return slice
}
```

**Perché.** Il nucleo si prova senza renderizzare niente. Lo stesso nucleo serve a React, Vue e ai test. L'adattatore resta leggibile in un colpo d'occhio.

### P3. `'use client'` sta in cima al file, file per file

**Regola.** Dove un pacchetto gira anche nei server component, ogni file che usa hook o eventi ha `'use client'` come prima riga. Tutto il resto resta server o neutro.

**Quanti.** 5/10: tanstack-query (22 file), tanstack-router (40), radix-primitives (45, anche nell'`index.ts` del componente), payload (526 file in `packages/ui`), nextjs (35).

**Esempio**: `tanstack-query` `packages/react-query/src/useQuery.ts:1-13` (MIT)

```ts
'use client'
import { QueryObserver } from '@tanstack/query-core'
import { useBaseQuery } from './useBaseQuery'
import type { DefaultError, QueryClient, QueryKey } from '@tanstack/query-core'
import type {
  DefinedInitialDataOptions,
  UndefinedInitialDataOptions,
} from './queryOptions'
import type {
  DefinedUseQueryResult,
  UseQueryOptions,
  UseQueryResult,
} from './types'
```

**Perché.** Un solo file client trascina nel browser tutto ciò che importa. Segnarlo in ogni foglia tiene piccola la parte che viaggia al cliente.

### P4. I tipi si importano a parte

**Regola.** `import type { X }` per i tipi, `import { x }` per i valori. Lo impone il compilatore o il lint, non la memoria.

**Quanti.** Usato in 10/10. Imposto in 5/10: zustand (`verbatimModuleSyntax`), react-router (`verbatimModuleSyntax` e regola lint), radix-primitives e trpc (`consistent-type-imports`), nextjs (`verbatimModuleSyntax` in `packages/next` e regola lint).

**Esempio**: `zustand` `src/react.ts:1-9` (MIT)

```ts
import React from 'react'
import { createStore } from './vanilla.ts'
import type {
  ExtractState,
  Mutate,
  StateCreator,
  StoreApi,
  StoreMutatorIdentifier,
} from './vanilla.ts'
```

**Perché.** Il bundler cancella gli import di soli tipi senza indovinare. Con `isolatedModules` o un compilatore diverso da `tsc` non si perde nessun effetto per sbaglio.

### P5. `tsconfig` severo, con le opzioni che prendono i buchi veri

**Regola.** `strict: true` sempre. Poi, secondo il caso, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noImplicitOverride`, `verbatimModuleSyntax`, `exactOptionalPropertyTypes`.

**Quanti.** `strict`: 10/10. `noUncheckedIndexedAccess`: 6/10 (query, router, radix, zustand, payload, trpc; zod lo tiene `false` nella base). `noImplicitReturns`: 4/10 (query, router, trpc, zod). `noImplicitOverride`: 4/10 (query, zod, payload, trpc). `verbatimModuleSyntax`: 3/10 (zustand, react-router, nextjs). `exactOptionalPropertyTypes`: 2/10 (zustand, zod).

**Esempio**: `zustand` `tsconfig.json:2-16` (MIT)

```json
  "compilerOptions": {
    "target": "esnext",
    "strict": true,
    "jsx": "react-jsx",
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "skipLibCheck": true /* FIXME remove this once redux-devtools/extension fixes it */,
    "allowImportingTsExtensions": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "verbatimModuleSyntax": true,
    "declaration": true,
    "isolatedDeclarations": true,
    "types": ["@testing-library/jest-dom/vitest"],
```

**Perché.** `array[i]` diventa `T | undefined` e il compilatore ti obbliga a pensare al caso vuoto. Le opzioni in più costano poco se le accendi al primo giorno e tanto se le accendi dopo.

### P6. `unknown` ai confini, `any` solo nei tipi, `!` quasi mai

**Regola.** Un valore che arriva da fuori è `unknown` e si restringe con `typeof`, `instanceof` o uno schema. Si esce presto dai casi sbagliati. `any` resta dentro le firme dei tipi complessi. `!` e `as` sono rari e hanno un motivo scritto.

**Quanti.** `unknown` usato in 10/10 (da 22 a 1069 occorrenze). `!` sotto 1 ogni 1000 righe in 10/10. `@ts-ignore` al massimo 0,2 ogni 1000 righe in 10/10. `@ts-expect-error` più frequente di `@ts-ignore` in 6/10 (query, radix, react-router, payload, trpc, nextjs). `@ts-expect-error` seguito da un testo nel 66% dei casi (169 su 254).

**Esempio**: `trpc` `packages/server/src/unstable-core-do-not-import/error/TRPCError.ts:35-49` (MIT)

```ts
export function getCauseFromUnknown(cause: unknown): Error | undefined {
  if (cause instanceof Error) {
    return cause;
  }

  const type = typeof cause;
  if (type === 'undefined' || type === 'function' || cause === null) {
    return undefined;
  }

  // Primitive types just get wrapped in an error
  if (type !== 'object') {
    // oxlint-disable-next-line typescript/no-base-to-string
    return new Error(String(cause));
  }
```

**Perché.** Un valore `unknown` non si può usare senza averlo controllato. Con `any` il controllo sparisce e l'errore arriva in produzione.

### P7. Unioni con un campo che le distingue, e `satisfies never` per chiudere

**Regola.** Esiti e stati sono unioni con un campo discriminante (`success`, `status`, `type`, `kind`). Uno `switch` sull'unione chiude con `default` e `x satisfies never`: se aggiungi un caso il compilatore ti ferma.

**Quanti.** Unioni con campo discriminante: 9/10 (tutti tranne zustand: 24 o più occorrenze). `satisfies never` o equivalenti: 5/10 (zod 19, nextjs 165, tanstack-router 5, radix-primitives 5, trpc 5). Radix lo scrive nel suo `AGENTS.md` come regola.

**Esempio**: `zod` `packages/zod/src/v4/core/util.ts:243-249` (MIT)

```ts
export type SafeParseResult<T> = SafeParseSuccess<T> | SafeParseError<T>;
export type SafeParseSuccess<T> = { success: true; data: T; error?: never };
export type SafeParseError<T> = {
  success: false;
  data?: never;
  error: errors.$ZodError<T>;
};
```

**Esempio**: `zod` `packages/zod/src/v4/core/visit.ts:184-188` (MIT)

```ts
      default: {
        // A new built-in kind becomes a compile error here; unknown user kinds fall through.
        kind satisfies never;
        return s;
      }
```

**Esempio**: `radix-primitives` `AGENTS.md:57-59` (MIT)

```md
- [ ] Prefer braces for control flow statements (if, for, while, etc.) over the `one-liner` syntax
- [ ] Prefer braces for switch cases
- [ ] Explicitly check `never` cases for more exhaustive type checking (eg. `value satisfies never`)
```

**Perché.** Il tipo dice cosa può succedere. Chi usa il risultato non può dimenticare il caso di errore, perché `data` esiste solo se `success` è `true`.

### P8. Errori come classi con i dati che servono, causa conservata

**Regola.** Un errore del dominio è una classe che estende `Error`, con campi tipizzati. Qualunque cosa venga lanciata si trasforma in un `Error` prima di usarla, e la causa originale resta nel campo `cause`.

**Quanti.** Classi `extends ...Error`: 8/10 (query 21, router 3, shadcn 3, zod 7, react-router 2, payload 40, trpc 11, nextjs 62). Uso di `cause`: 7/10 con almeno 7 occorrenze (query, router, radix, react-router, payload, trpc, nextjs).

**Esempio**: `tanstack-query` `packages/query-core/src/retryer.ts:120-128` (MIT)

```ts
export class CancelledError extends Error {
  revert?: boolean
  silent?: boolean
  constructor(options?: CancelOptions) {
    super('CancelledError')
    this.revert = options?.revert
    this.silent = options?.silent
  }
}
```

**Perché.** Chi intercetta l'errore fa `instanceof` e legge i campi, non analizza stringhe. La causa originale non si perde.

### P9. Uno schema ai confini, il tipo viene dallo schema

**Regola.** Tutto ciò che entra da fuori (opzioni, configurazione, corpo di una richiesta) passa da uno schema Zod con `safeParse` o `parse`. Il tipo si deduce con `z.infer`, non si riscrive a mano.

**Quanti.** 4/10 lo fanno nel proprio codice di produzione: shadcn-ui (48 usi), tanstack-router (32, adattatori di validazione), payload (26), nextjs (34, schema di `next.config`). Zod e tRPC sono il meccanismo stesso: tRPC accetta uno schema come parser dell'input di ogni procedura.

**Esempio**: `shadcn-ui` `packages/shadcn/src/commands/init.ts:81-95` (MIT)

```ts
export const initOptionsSchema = z.object({
  cwd: z.string(),
  name: z.string().optional(),
  preset: z.union([z.boolean(), z.string()]).optional(),
  components: z.array(z.string()).optional(),
  yes: z.boolean(),
  defaults: z.boolean(),
  force: z.boolean(),
  reinstall: z.boolean().optional(),
  silent: z.boolean(),
  isNewProject: z.boolean().default(false),
  cssVariables: z.boolean().default(true),
  rtl: z.boolean().optional(),
  pointer: z.boolean().optional(),
  base: z.enum(PRESET_BASES).optional(),
```

**Esempio**: `nextjs` `packages/next/src/server/config.ts:2769-2777` (MIT)

```ts
  // We only validate the config against schema in non minimal mode
  const { configSchema } =
    require('./config-schema') as typeof import('./config-schema')
  const state = configSchema.safeParse(userConfig)

  if (!state.success) {
    const [warnings, fatalErrors] = normalizeNextConfigZodErrors(state.error)
    const hasFatalErrors = fatalErrors.length > 0
```

**Perché.** Il tipo e il controllo a runtime non possono divergere, perché sono la stessa cosa. Il ramo `!state.success` obbliga a decidere cosa fare con un input sbagliato.

### P10. Componenti: tipo `<Nome>Props` esportato, `ref`, niente `default`

**Regola.** Ogni componente ha un tipo `<Nome>Props`, costruito sulle props dell'elemento che avvolge, esportato dall'indice. Il `ref` si inoltra. Si usano export con nome.

**Quanti.** 6/10 (radix-primitives 520 tipi `Props`, payload 594, nextjs 120, tanstack-router 60, react-router 45, tanstack-query 20).

**Esempio**: `radix-primitives` `packages/react/checkbox/src/checkbox.tsx:209-215` (MIT)

```ts
type CheckboxElement = React.ComponentRef<typeof Primitive.button>;
type PrimitiveButtonProps = React.ComponentPropsWithoutRef<typeof Primitive.button>;
interface CheckboxProps extends Omit<PrimitiveButtonProps, 'checked' | 'defaultChecked'> {
  checked?: CheckedState | undefined;
  defaultChecked?: CheckedState | undefined;
  required?: boolean | undefined;
  onCheckedChange?: { bivarianceHack(checked: CheckedState): void }['bivarianceHack'] | undefined;
```

**Perché.** Chi usa il componente può passargli tutto ciò che accetta l'elemento sotto. Il nome del tipo si trova senza cercare.

### P11. File e funzioni piccoli, gli input in un oggetto

**Regola.** File sotto le 130 righe di mediana. Funzioni che finiscono presto con un ritorno anticipato. Quando gli input sono più di tre, un solo parametro oggetto con nomi.

**Quanti.** Mediana file tra 24 e 127 righe in 10/10 (tabella della sezione 3). Funzioni dichiarate alla radice del file con più di 200 righe: mediana di 3,4 ogni 100 file (da 0 a 18,4); con più di 400 righe: mediana di 1,1 ogni 100 file (da 0 a 3,9). Funzioni con 5 o più parametri posizionali: sotto il 7% in 10/10, 0% in quattro (query, radix, trpc, zustand). Nel `TRPCError` sopra e qui sotto: prima si escludono i casi sbagliati, poi viene il percorso normale.

**Esempio**: `payload` `packages/payload/src/uploads/transformState/validateTransformState.ts:26-37` (MIT)

```ts
export function getTransformStateError({
  original,
  transformers,
  value,
}: {
  original?: Dimensions | null
  transformers: readonly UploadTransformer[]
  value: unknown
}): TransformStateError | undefined {
  if (value === null || value === undefined) {
    return undefined
  }
```

**Perché.** Una funzione che cabe in uno schermo si legge senza scorrere. Un oggetto con nomi si legge nella chiamata e non si sbaglia l'ordine.

### P12. I test stanno vicino al codice e il nome è una frase sul comportamento

**Regola.** Un file di test per unità, accanto al codice o in una cartella di test dello stesso pacchetto. `describe` nomina l'unità, `it` dice che cosa deve succedere, in inglese.

**Quanti.** Test presenti in 10/10. Vitest come corridore in 8/10 (query, router, shadcn, radix, zod, zustand, payload, trpc; nextjs e react-router usano Jest). Nomi che cominciano con «should» in 6/10 (query, router, shadcn, radix, payload, nextjs); gli altri usano un verbo al presente («creates a store hook», «derives ui aliases»). Radix organizza `describe('given a disabled Checkbox')` per situazione.

**Esempio**: `radix-primitives` `packages/react/checkbox/src/checkbox.test.tsx:38-52` (MIT)

```tsx
    it('should have no accessibility violations', async () => {
      expect(await axe(rendered.container)).toHaveNoViolations();
    });

    it('should toggle the indicator when clicked', async () => {
      const checkbox = screen.getByRole(CHECKBOX_ROLE);
      await act(async () => fireEvent.click(checkbox));

      let indicator = screen.queryByTestId(INDICATOR_TEST_ID);
      expect(indicator).toBeVisible();

      await act(async () => fireEvent.click(checkbox));
      indicator = screen.queryByTestId(INDICATOR_TEST_ID);
      expect(indicator).not.toBeInTheDocument();
    });
```

**Perché.** Quando un test fallisce, il nome è già il messaggio. Un test chiamato come la funzione non dice che cosa si è rotto.

### P13. I tipi si provano con test

**Regola.** Una libreria che promette un tipo scrive un test del tipo con `expectTypeOf`, in un file `.test-d.ts` o nello stesso test. Un `@ts-expect-error` accanto a un caso che deve essere rifiutato.

**Quanti.** 5/10 con oltre 150 asserzioni (query 3496, router 2881, trpc 772, zod 724, zustand 158).

**Esempio**: `zod` `packages/zod/src/v4/classic/tests/anyunknown.test.ts:13-19` (MIT)

```ts
test("check unknown inference", () => {
  const t1 = z.unknown();
  t1.optional();
  t1.nullable();
  type t1 = z.infer<typeof t1>;
  expectTypeOf<t1>().toEqualTypeOf<unknown>();
});
```

**Perché.** Un tipo che si rompe non lo vede nessun test normale. Lo vede solo l'utente della libreria.

### P14. TSDoc sulle API pubbliche: comportamento, parametri, esempio

**Regola.** Ogni funzione, interfaccia e opzione esportata ha un commento `/** */` in inglese che dice che cosa fa, cosa ritorna e cosa può andare storto. Quando serve, `@param`, `@returns`, `@example`, `@deprecated` con il rimpiazzo.

**Quanti.** 6/10 hanno almeno 40 `@example` nella produzione: query 351, payload 117, nextjs 79, react-router 59, trpc 47, router 41. Zod è l'eccezione dichiarata: il suo `AGENTS.md` chiede JSDoc minimi, una frase sola.

**Esempio**: `tanstack-query` `packages/query-core/src/retryer.ts:22-35` (MIT)

```ts
/**
 * Runs a function with retries, and can pause, continue, or cancel it. Queries and mutations use
 * one for each fetch or execution.
 */
export interface Retryer<TData = unknown> {
  /**
   * The promise that resolves with the data, or rejects once retries are exhausted or it is
   * cancelled.
   */
  promise: Promise<TData>
  /**
   * Cancels the run, rejecting `promise` with a `CancelledError`.
   */
  cancel: (cancelOptions?: CancelOptions) => void
```

**Perché.** La documentazione sta nel posto dove il programmatore la legge, nell'editor.

### P15. I commenti spiegano il perché e rimandano alla fonte

**Regola.** Un commento dice una cosa che il codice non dice: la ragione, il vincolo, il bug di un altro progetto, con il link. Non racconta i passi. Un `TODO` dice quando si toglie.

**Quanti.** Commenti con un link a issue, specifica o documentazione: 9/10 (tutti tranne shadcn-ui; da 5 a 614 occorrenze). Commenti che raccontano i passi («Step 1», «First,», «Then,»): sotto 0,6 ogni 1000 righe in 10/10 e zero in due (zod, zustand). Zod chiede nel suo `AGENTS.md` commenti brevi, un frammento in minuscolo, e ha uno script `check:comments` in CI.

**Esempio**: `zustand` `src/vanilla.ts:66-72` (MIT)

```ts
  const setState: StoreApi<TState>['setState'] = (partial, replace) => {
    // TODO: Remove type assertion once https://github.com/microsoft/TypeScript/issues/37663 is resolved
    // https://github.com/microsoft/TypeScript/issues/37663#issuecomment-759728342
    const nextState =
      typeof partial === 'function'
        ? (partial as (state: TState) => TState)(state)
        : partial
```

**Esempio**: `trpc` `packages/server/src/unstable-core-do-not-import/error/TRPCError.ts:24-33` (MIT)

```ts
/**
 * Errors from another realm (e.g. `node:vm`, iframes) fail `instanceof Error`
 * but still carry the `[object Error]` brand.
 */
function isErrorLike(value: unknown): value is Error {
  return (
    value instanceof Error ||
    Object.prototype.toString.call(value) === '[object Error]'
  );
}
```

**Perché.** Il perché non si ricava dal codice. Il link fa vedere quando il commento non serve più.

### P16. Controlli separati e un solo comando che li lancia tutti

**Regola.** `typecheck`, `lint`, `format`, `test` sono script diversi. Un comando li raccoglie per la CI. Si aggiungono controlli sul pacchetto e sul codice morto.

**Quanti.** Script di tipi, lint e test separati: 10/10. Un formatter con un controllo `format:check` o equivalente: 10/10 (Prettier in router, shadcn, zustand, react-router, nextjs; oxfmt in query, radix, payload, trpc; Biome in zod). Regole degli hook (`rules-of-hooks`): 4/10 come errore (query, radix, trpc, nextjs). Controlli di codice morto o di cicli: 4/10 (query e router con `knip`, zod con `madge --circular`, trpc con `ts-prune`). Controllo del pacchetto pubblicato (`publint`, `attw`): 3/10 (query, router, zod).

**Esempio**: `zustand` `package.json:79-83` (MIT)

```json
    "test": "pnpm run \"/^test:.*/\"",
    "test:format": "prettier . --list-different",
    "test:types": "tsc --noEmit",
    "test:lint": "eslint .",
    "test:spec": "vitest run",
```

**Esempio**: `trpc` `.oxlintrc.json:112-116` (MIT)

```json
        // Not in typescript-eslint's presets, but we like them
        "typescript/no-non-null-assertion": "error",
        "typescript/consistent-type-imports": "error",
        "typescript/switch-exhaustiveness-check": "error",
        "max-params": ["error", 3],
```

**Perché.** Quando un controllo cade, sai quale. Un controllo in meno nella CI è un tipo di errore in più in produzione.

## 5. Anti-pattern: come non si scrive

Gli esempi qui sotto sono nostri e non vengono da un repo. Ognuno ha il pattern che lo corregge.

### A1. `any` per far tacere il compilatore (P6)

Esempio nostro, non da un repo. Come non si scrive:

```ts
const data: any = await res.json();
return data.items.map((i: any) => i.name);
```

Come si scrive:

```ts
const parsed = ItemsResponse.safeParse(await res.json());
if (!parsed.success) return { ok: false, error: parsed.error };
return { ok: true, names: parsed.data.items.map((item) => item.name) };
```

### A2. `as` su un dato che arriva da fuori (P6, P9)

Esempio nostro, non da un repo. Come non si scrive: `const user = (await res.json()) as User;`. Il tipo promette quello che il server non garantisce. Come si scrive: uno schema con `safeParse` e il tipo da `z.infer`.

### A3. `@ts-ignore` senza motivo (P6)

Esempio nostro, non da un repo. Come non si scrive:

```ts
// @ts-ignore
const el = ref.current.focus();
```

Come si scrive:

```ts
// @ts-expect-error the DOM types of this React version lack `inert`; remove after the upgrade
<div inert="" />
```

`@ts-expect-error` si rompe da solo quando il problema sparisce. `@ts-ignore` resta per sempre.

### A4. Un componente da 700 righe con dodici `useState` (P2, P10, P11)

Esempio nostro, non da un repo. Come non si scrive: una `XView` che carica, valida, filtra, impagina e disegna tutto in una funzione. Come si scrive: uno hook (o un modulo senza React) per i dati e le regole, componenti piccoli per le parti, la vista che li compone. Zustand fa il nucleo in 100 righe e l'adattatore React in 64.

### A5. `export *` in ogni indice (P1)

Esempio nostro, non da un repo. Come non si scrive: `export * from "./internal";`. Come si scrive: un elenco con nome e `export type { ... }` a parte, come l'`index.ts` di `query-core`.

### A6. `switch` su un'unione senza chiusura (P7)

Esempio nostro, non da un repo. Come non si scrive:

```ts
switch (event.type) {
  case "open": return handleOpen(event);
  case "close": return handleClose(event);
}
```

Come si scrive:

```ts
switch (event.type) {
  case "open": return handleOpen(event);
  case "close": return handleClose(event);
  default: {
    event satisfies never;
    return;
  }
}
```

### A7. `'use client'` su un layout o su un file che importa codice del server (P3)

Esempio nostro, non da un repo. Come non si scrive: `'use client'` in cima a una pagina intera perché un bottone ha un `onClick`. Come si scrive: la pagina resta server, il bottone è un file a parte con `'use client'`.

### A8. Il commento che racconta il codice (P15)

Esempio nostro, non da un repo. Come non si scrive:

```ts
// Step 1: get the user
const user = await getUser(id);
// Step 2: check the user
if (!user) return null;
```

Come si scrive: niente commento, il codice si legge. Il commento serve per il perché: `// getUser returns null after a soft delete; callers must not treat that as an error`.

### A9. Sei parametri uno dopo l'altro (P11)

Esempio nostro, non da un repo. Come non si scrive: `createInvoice(client, amount, currency, due, note, draft)`. Come si scrive: `createInvoice({ client, amount, currency, due, note, draft })`, come `createClientUploadReceipt` di Payload.

### A10. Il test che si chiama come la funzione (P12)

Esempio nostro, non da un repo. Come non si scrive: `it("works", ...)` o `test("parseDate", ...)`. Come si scrive: `it("returns null for a date past the end of the month", ...)`. Dice cosa si rompe quando cade.

### A11. `catch (e) { console.log(e) }` (P8)

Esempio nostro, non da un repo. Come non si scrive: l'errore viene stampato e ingoiato. Come si scrive: si restringe `unknown`, si avvolge in un `Error` con `cause` se serve, e si rilancia o si ritorna come esito. La libreria tRPC lo fa in `getTRPCErrorFromUnknown`.

### A12. Un tipo scritto a mano accanto allo schema (P9)

Esempio nostro, non da un repo. Come non si scrive: `type Config = { port: number }` più `const ConfigSchema = z.object({ port: z.number() })`. I due divergono al primo cambio. Come si scrive: `type Config = z.infer<typeof ConfigSchema>`.

## 6. Controlli automatici proposti

Ogni controllo ha un codice. «Disponibile» vuol dire che si fa con strumenti già installati (`tsc`, `eslint`, `bun test`, `rg`, uno script Python senza dipendenze). «Proposta, serve via libera» vuol dire che chiede una dipendenza nuova: non è installata, la decide Ciro. Per ogni controllo che trova violazioni vecchie si parte da un numero di base e si impedisce che salga (ratchet).

| Codice | Cosa misura | Strumento | Soglia | Dove gira | Stato |
|---|---|---|---|---|---|
| TS-01 | `tsconfig` severo: `strict`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noImplicitOverride`, `verbatimModuleSyntax` | `tsc --noEmit -p tsconfig.scuola.json` (un file che estende quello attuale e accende le opzioni) | numero di errori di base, mai più alto; obiettivo 0 | gate della console | Disponibile |
| TS-02 | `any`, `@ts-ignore`, `as unknown as`, `!` in produzione | `rg` con le espressioni della sezione 3 | `any` 0 nel codice applicativo, `@ts-ignore` 0, `!` 0, `@ts-expect-error` sempre con testo | gate della console | Disponibile |
| TS-03 | Regole di lint che guardano i tipi: `no-floating-promises`, `switch-exhaustiveness-check`, `consistent-type-imports`, `no-non-null-assertion`, `no-explicit-any` | `eslint` con `typescript-eslint` (già presente tramite `eslint-config-next`) e `parserOptions.projectService` | 0 errori con `--max-warnings 0` | `bun run lint` | Disponibile (solo configurazione) |
| TS-04 | `switch` su unioni senza `default` con `satisfies never` | `rg` più script che confronta `switch` e `satisfies never` | ogni nuovo `switch` su un'unione chiude con `satisfies never` | gate della console | Disponibile |
| TS-05 | Funzioni lunghe alla radice del file | script Python senza dipendenze (come quello della sezione 7) | nessuna nuova funzione sopra 200 righe; il totale non sale | gate della console | Disponibile |
| TS-06 | File lunghi | `wc -l` | nessun nuovo file sopra 1000 righe; il totale non sale | gate della console | Disponibile |
| TS-07 | Esportazioni mai usate fuori dal proprio file | script Python (nome esportato cercato in tutti gli altri file); in alternativa `knip` | il totale non sale; obiettivo meno di 5% | gate della console | Disponibile con lo script; `knip` Proposta, serve via libera |
| TS-08 | Cartelle con troppi file | `find` | nessuna nuova cartella sopra 60 file | gate della console | Disponibile |
| TS-09 | Test dei tipi per schemi e tipi pubblici | `expectTypeOf` di `bun:test` (da verificare nella versione in uso) o un tipo `Equal<A, B>` locale, controllato da `tsc` | un test dei tipi per ogni tipo esportato da `lib/schemas.ts` che non sia `z.infer` | `bun test` e `tsc` | Disponibile (da provare) |
| TS-10 | Formattazione | `prettier --check`, `oxfmt --check` o `biome check` | 0 differenze | gate della console | Proposta, serve via libera (nessun formatter installato) |
| TS-11 | `'use client'` come prima riga, e nessun file `'use client'` che importa `server-only` o moduli di `lib/server` | `rg` | 0 violazioni | gate della console | Disponibile |
| TS-12 | Commenti: inglese, niente banner, niente «Step N», link per i workaround | `rg` | banner e racconti dei passi non salgono | gate della console | Disponibile |
| TS-13 | Nomi dei test: frase sul comportamento, in inglese | `rg` sui `it(`/`test(` | nessun nome di una parola o uguale a un nome di funzione | `bun test` | Disponibile |
| TS-14 | Cicli di import | `madge --circular` | 0 | gate della console | Proposta, serve via libera |
| TS-15 | Script `.mjs` fuori dal tipo-controllo | `rg -L '@ts-check' scripts/*.mjs` | 0 file senza `// @ts-check` | gate della console | Disponibile |
| TS-16 | Test degli esempi della scuola | `python3 -I scripts/scuola/verifica-esempi.py` | esce 0 | CI di Kepler | Disponibile |

## 7. Applicazione a er0s, in sola lettura

Cartella letta: `/home/autcir/Work/er0s_harness/ui` (commit `26d98271`). Nessuna scrittura, nessuna build, nessun `tsc`. Solo `rg`, `awk`, `wc` e script Python che leggono i file. Prima ho letto `AGENTS.md`, `ui/AGENTS.md` e `ui/design-system/rules/design-system.md`: sono regole su colori e token, non toccano TypeScript, quindi non le conto come differenza.

Dimensione del codice: 532 file di produzione, 110.946 righe, mediana 119 righe per file, 90° percentile 492. Test: 173 file, 1514 `it`/`test`.

### Le 7 differenze più grandi

| # | Differenza | Numero misurato | Dove | Scuola | Controllo |
|---|---|---|---|---|---|
| 1 | Funzioni lunghissime alla radice del file | 81 funzioni sopra 200 righe (15,2 ogni 100 file) e 25 sopra 400 (4,7 ogni 100 file) | `ui/src/components/views/DocumentsView.tsx:189` (1354 righe), `McpSkillsMarketView.tsx:123` (1126), `BrowserView.tsx:126` (1045), `BillingContrattiView.tsx:152` (935), `Dashboard.tsx:69` (760) | mediana 3,4 e 1,1 ogni 100 file; solo react-router è vicino (18,4 e 3,9) | TS-05 |
| 2 | Esportazioni che nessun altro file usa | almeno 667 su 3602 (18,5%); 129 solo in `lib/schemas.ts` | `ui/src/lib/schemas.ts` (3203 righe), `ui/src/components/core-ui.tsx:31` (`useSectionChrome`), `core-ui.tsx:116` (`Kpi`), `core-ui.tsx:222` (`Seg`) | 4/10 controllano il codice morto in CI (`knip`, `madge`, `ts-prune`) | TS-07 |
| 3 | `tsconfig` con una sola opzione severa | `strict` e basta; mancano `noUncheckedIndexedAccess` (6/10), `noImplicitReturns` (4/10), `noImplicitOverride` (4/10), `verbatimModuleSyntax` (3/10); `target` ES2017 contro ES2020 o più in query, zod e radix | `ui/tsconfig.json:3` (`target`), `:9` (`allowJs: true`), `:11` (`strict: true`) | P5 | TS-01 |
| 4 | Lint che non guarda i tipi | 0 regole `no-floating-promises`, `switch-exhaustiveness-check`, `consistent-type-imports`, `no-non-null-assertion`; 72 `switch` in produzione, 26 `default:`, 0 `satisfies never` | `ui/eslint.config.mjs:2-3` (solo i preset di Next) | tRPC le ha tutte come errori; Next.js ha `switch-exhaustiveness-check` e `consistent-type-imports`; Radix ha `consistent-type-imports` | TS-03, TS-04 |
| 5 | Nessun test dei tipi | 0 `expectTypeOf` in 173 file di test, con 288 schemi in `lib/schemas.ts` e 429 `z.infer` | `ui/src/lib/schemas.ts:1` | 5/10 provano i tipi (query 3496, router 2881) | TS-09 |
| 6 | Nessun formatter né controllo di formato | nessun file di configurazione Prettier, oxfmt o Biome in `ui` né alla radice; nessuno script `format` | `ui/package.json:5-12` (gli script sono `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `build:tokens`) | 10/10 hanno formatter e controllo | TS-10 |
| 7 | Cartelle piatte molto grandi | 155 file di produzione in `ui/src/lib`, 150 in `ui/src/components/views` | `ui/src/lib/`, `ui/src/components/views/` | cartella più grande per repo: mediana 30 file; il record è 131 (`payload/packages/payload/src/utilities`, molti file piccoli) | TS-08 |

Le differenze 1 e 2 pesano di più: costano ogni giorno a chi legge e a chi cambia. Le differenze 3 e 4 sono le più economiche da chiudere: una riga di configurazione, un numero di partenza, poi un tetto che non sale.

### Cosa er0s fa già bene

- `any`: 1 in 110.946 righe (la scuola va da 0,1 a 20 ogni 1000). `@ts-ignore`: 0. `!`: 0.
- `as X` su altri tipi: 4,2 ogni 1000 righe, contro 3,9 a 29,5 della scuola.
- Schemi: 847 usi di Zod, 429 `z.infer`, 86 `safeParse` (P9). 0 casi di `await res.json() as T`.
- `eslint-disable` con motivo scritto dopo `--`: 10 su 21. Nella scuola il 15%.
- Divisione del codice: `components/lazy-views.tsx` carica ogni vista con `next/dynamic`.
- Nomi dei test: frasi in inglese sul comportamento (1514).
- I commenti sono quasi tutti in inglese: 6 righe in italiano in `ui/src` (`AccessView.tsx:384`, `:413`, `:420`, `:1111`, `app/page.tsx:6`, `app/portale/page.tsx:29`), contro la regola di `AGENTS.md`.

### Come sono stati misurati i numeri

Gli script stanno nella cartella di lavoro della sessione e non sono nel repo. Per ripeterli in Kepler: TS-05, TS-07 e TS-08 hanno bisogno di uno script Python di una trentina di righe ciascuno. Le regole di conteggio sono quelle della sezione 3. Le funzioni si contano come quelle dichiarate alla radice del file (`function` o `const x = (...) => {`) fino alla `}` in prima colonna.
