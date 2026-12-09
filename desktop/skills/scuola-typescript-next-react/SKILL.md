---
name: scuola-typescript-next-react
description: Load when writing, editing or reviewing TypeScript, Next.js or React frontend code. Rules distilled from 10 maintained MIT repos (Next.js, TanStack Query and Router, shadcn/ui, Radix, Zod, Zustand, React Router, Payload, tRPC). Each rule carries its N/10 count.
---

# School of code: TypeScript, Next.js, React

Source and evidence: `docs/scuola/typescript-next-react.md` (Italian, with verbatim examples and licenses). Counts are "N/10 repos". A rule is here only if 3 or more repos follow it. Code and comments in your output are English. User-facing text follows the project language.

## Before you write

1. Read the project's `tsconfig.json`, lint config and `AGENTS.md`. Project rules win over this file.
2. Find the nearest similar module and copy its shape, not its bugs.
3. Decide the boundary first: what is public, what is server, what is client.

## Rules to follow

Modules and boundaries
- Export through an explicit named list in `index.ts` and `export type { ... }` for types; no `export *` for new code (8/10). Keep internals unexported.
- Package manifests list `exports`, `files` and `sideEffects: false` (9/10).
- Put logic in a framework-free module; keep the React hook or component a thin adapter (6/10).
- `'use client'` is the first line of each file that needs it; do not put it on pages or layouts that can stay server (5/10).
- Import types with `import type` (10/10 use it, 5/10 enforce it with `verbatimModuleSyntax` or lint).

Types and errors
- `strict: true` always (10/10). Add `noUncheckedIndexedAccess` (6/10), `noImplicitReturns` (4/10), `noImplicitOverride` (4/10) when the project allows.
- Data from outside is `unknown`. Narrow it with `typeof`, `instanceof` or a schema (10/10).
- Application code has zero `any`. In library type plumbing `any` stays inside signatures and carries a reason.
- Non-null `!` stays under 1 per 1000 lines (10/10). Never `@ts-ignore`; use `@ts-expect-error` with a reason (6/10 prefer it).
- Model results and states as unions with a discriminant field (`success`, `status`, `kind`) (9/10). Close a `switch` over a union with `default: { x satisfies never }` (5/10).
- Domain errors are classes extending `Error` with typed fields; keep the original in `cause` (8/10). Wrap anything thrown that is not an `Error` before you use it.
- Validate input at the boundary with a Zod schema and `safeParse`; derive the type with `z.infer`, never retype it (4/10 do it in their own code; Zod and tRPC are the mechanism).

Components and functions
- Export a `<Name>Props` type built on the wrapped element's props; forward `ref`; use named exports (6/10).
- Keep files small: the median is 24 to 127 lines in all 10 repos. A top-level function over 200 lines is a smell (median 3.4 per 100 files).
- Return early on the bad case, then the normal path. With more than 3 inputs, take one options object (under 7% of functions have 5 or more positional params).

Tests
- Test file next to the code or in the package's test folder; Vitest where the project has it (8/10).
- `describe(<unit>)` plus `it("<behavior sentence>")`, English (10/10). Never `it("works")`.
- Public types get type tests with `expectTypeOf` and a `@ts-expect-error` for the rejected case (5/10).

Comments and docs
- Public API gets TSDoc: what it does, what it returns, what can fail; `@example` for non-obvious use; `@deprecated` names the replacement (6/10 with 40 or more examples).
- A comment says why: the constraint, the upstream bug and its link (9/10 link to an issue, spec or doc). A `TODO` says when it can go.
- Never narrate steps ("Step 1", "First,"), never restate the code, no banner lines, no commented-out code.

Gate
- Separate scripts for typecheck, lint, format and test, and one command that runs them all (10/10). Hooks rules (`rules-of-hooks` as error) where React is used (4/10).
- Lint with type-aware rules: `no-floating-promises`, `switch-exhaustiveness-check`, `consistent-type-imports`, `no-non-null-assertion` (tRPC has all four as errors).

## Checklist before you hand over

- [ ] No new `any`, `as` on external data, `!`, `@ts-ignore`, `export *`.
- [ ] Every new input from outside passes a schema or an `unknown` narrowing.
- [ ] Every new `switch` over a union ends with `satisfies never`.
- [ ] New public symbols have TSDoc; new comments say why.
- [ ] No new function over 200 lines, no new file over 1000 lines, no new folder over 60 files.
- [ ] Tests are named as behavior sentences; new public types have a type test.
- [ ] Client files start with `'use client'`; nothing server-only is imported into them.

## Commands

Run the project's own checks first: `typecheck`, `lint`, `test`, `format:check` from `package.json`.

Optional school measurements (read-only, no new dependency):
- `rg -n --glob '!**/*.test.*' ': any\b|as any\b|@ts-ignore|as unknown as' src`
- `rg -n 'switch \(' src | wc -l` against `rg -n 'satisfies never' src | wc -l`
- `rg -L '^.use client.' $(rg -l 'useState|useEffect|onClick' src --glob '*.tsx')` lists client files without the directive
- `python3 -I scripts/scuola/verifica-esempi.py docs/scuola/typescript-next-react.md` checks the school's own examples against the downloaded repos.

The full list of automatic checks (TS-01 to TS-16) is in section 6 of the school page. Checks that need a new dependency are proposals: do not install them without Ciro's approval.

## Do not

- Do not copy code from the school repos; follow the pattern and write your own.
- Do not turn a rule into a rewrite of untouched code. Apply it to what you write or change.
