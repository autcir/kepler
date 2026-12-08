# Web client

The Kepler interface is a React 19 single-page application built with Vite and TypeScript. It is
intentionally small: no router library, no state library, no component framework. The API is the
state.

## Views

| Hash route | View | API calls |
|---|---|---|
| `#/projects` | Project list and creation | `GET/POST /api/v1/projects` |
| `#/projects/:id` | Project detail, runs, run creation | `GET /api/v1/projects`, `GET/POST /api/v1/runs` |
| `#/runs/:id` | Run board and task creation | `GET /api/v1/runs/:id`, `GET /api/v1/projects/:id/tree`, `POST /api/v1/runs/:id/tasks` |
| `#/brain` | Brain milestone placeholder | none |

The hash router lives in `web/src/router.ts`. Add a route by extending the `Route` union and the
switch in `web/src/App.tsx`.

## Session

`AuthProvider` restores the session from `sessionStorage`, validates it with
`GET /api/v1/auth/me`, and listens for the `kepler:unauthorized` event emitted by the API client on a
401. Logging out revokes the server session and clears local state.

The bearer token transport is temporary. See
[decision 0003](../decisions/0003-session-transport.md).

## API client

`web/src/api/client.ts` is the only place that calls `fetch`. It:

- prefixes `VITE_API_URL` when set (empty by default, so the same origin is used);
- attaches the bearer token;
- normalises errors into `ApiRequestError` with a status, code and message;
- emits the unauthorized event;
- exposes one typed function per endpoint used by the UI.

Types in `web/src/api/types.ts` mirror the Rust response structs. A contract change updates the
client in the same pull request.

## Design system

Tokens live in `web/src/styles/tokens.css`:

- spacing scale from 4 px to 48 px;
- radii, type scale, line heights and motion durations;
- dark palette (default) and light palette;
- Inter for interface text, Geist Mono for identifiers and agent names.

Components use `--cc-*` variables only. Literal colours belong to the token file. The brand assets
are the original Kepler symbol and wordmark, under `web/src/assets/brand/`.

## Adding a screen

1. Add the endpoint and its OpenAPI annotation in Rust.
2. Regenerate the contract with `make contract`.
3. Add the typed function and response types in `web/src/api/`.
4. Add the view and route.
5. Cover the empty, loading, error and populated states.
6. Exercise the flow in a real browser on desktop and mobile; attach screenshots to the pull
   request.

## Accessibility baseline

- Semantic landmarks: `nav`, `main`, `header`, labelled sections.
- Visible `:focus-visible` outline on every interactive element.
- 44 px navigation targets, labelled form controls, `role="alert"` on errors.
- Reduced-motion support.
- No colour-only status: each status pill contains its label.
