# Kepler workflow workspace

## Implementation map

| Area | Source of truth |
| --- | --- |
| Project membership and permissions | Existing Command Center Express API and workspace store |
| Visual editor and node inspector | Command Center renderer, React Flow and the backend node registry |
| Workflow drafts, published graph versions, runs and events | Existing atomic workspace state file |
| Project snapshot | Existing task, repository and project intelligence records |
| Planning, model routing, approvals and agent dispatch | Central Brain, Governor and the existing execution adapters |

A draft may contain loose nodes. The server validates node versions, configuration keys, edges and topology on save. Publishing or execution additionally requires one manual trigger, complete configuration and a path from the trigger to each node. A saved revision prevents a stale editor from overwriting a newer draft. Publishing stores a separate graph version.

Manual runs accept JSON. A project snapshot reads repository index provenance and task counts for that workflow’s project. A comparison node checks a JSON scalar and can skip its downstream nodes. To build two branches, connect the same source to two comparison nodes and set one to **Equals** and the other to **Does not equal**. Branches execute in dependency order, with up to four ready nodes running together. **Collect branch results** combines up to eight incoming JSON results in connection order and omits skipped branches. A failed node ends the run.

Test runs use the saved draft and published runs use the latest published graph. The backend persists the start, per-node events and terminal result. The renderer polls for active runs and refreshes execution history. Cancellation takes effect at a node boundary. After a process interruption, reopening shows the run as interrupted and retains its saved events. Use Retry published to run the same retained graph version and input after a failed or cancelled published run. Resume starts a linked execution for an interrupted published run and reuses the successful and skipped node outputs already saved. Retry starts a new execution and links it to the original. Drafts can be tested again from the editor. The local store keeps up to 30 published versions per workflow and approximately 200 recent runs across the workspace, retaining any in-flight runs. Execution events record JSON that project members can read. Use non-secret JSON as trigger input.

Brain collaboration creates a project-scoped session and sends the workflow topology and the operator’s question to the existing Brain planner. It uses the project’s existing routing and approval rules. The workflow editor submits plans with task creation disabled. The full Brain view carries the same session and project into review.

## Compatibility

Kepler has its own Electron application ID, desktop launcher, application profile, Linux autostart entry, and `kepler://` deep-link registration. VDO retains its existing profile and launcher. Kepler uses the same workspace state format and ships the upstream license and attribution. The Kepler updater selects Kepler AppImages.

## Scheduled and inbound runs

Use the Test tab to schedule a published version with JSON input at intervals from 1 to 10080 minutes. A schedule uses the version selected when you save it. The desktop backend must be running to execute it. On restart an overdue schedule can run once, then starts its next interval from the current time. The scheduler checks the creator's current project access and run permission and disables a schedule whose authorization is gone.

An authenticated caller with project run permission can send `POST /api/v1/workflows/{id}/inbound` with `revision`, `runId` (a UUID) and a JSON `input` value. The endpoint starts the latest published version and returns its execution. Send the same UUID with the same payload to retrieve an already accepted request. Send ordinary JSON without secrets because project members can read execution input and output.

## n8n self-hosted

The **Run an n8n workflow** node calls an operator-configured webhook within the current Kepler project. Set `KEPLER_N8N_WEBHOOKS` to a JSON array with objects containing `projectId`, `key`, `url`, optional `testUrl` and `tokenEnv`. The latter names a separate backend environment variable with the prefix `KEPLER_N8N_TOKEN_`. Configure the matching bearer credential on the n8n webhook. The node inspector lists the configured names for the project. Kepler sends the incoming JSON and an idempotency key and records the resulting JSON in the workflow log. Keep response data appropriate for project readers.

Draft runs require a separate test endpoint. Published runs use the configured production endpoint. An n8n workflow may have external side effects, so Kepler blocks automated replay and checkpoint resumption of runs that include n8n. Check the n8n execution log before choosing to start another run.

Administrators can create an inactive, authenticated JSON webhook draft directly in n8n. Set `KEPLER_N8N_AUTHORING` to an array of objects with `projectId`, `baseUrl`, `apiKeyEnv` and `credentialId`. The API key environment-variable name uses the prefix `KEPLER_N8N_API_`. Use an existing Header Auth credential in n8n. Inspect or extend the draft in n8n. Kepler can send a sample body through n8n's manual run API, verify the successful execution ID and publish exactly the tested version after an explicit approval. Set optional `webhookTokenEnv` in the same project authoring configuration to make the published webhook immediately discoverable in Kepler's workflow catalog. It names the backend bearer token matching the Header Auth credential. The generated template returns only the JSON body.

From the editor, **Build proposal** turns a brief naming one connected n8n workflow into an editable Kepler graph. For example, `Run qa every 30 minutes` builds a relay to `qa` and suggests a 30-minute interval. Saving, testing, publishing and enabling the schedule are explicit actions.

For a published workflow, the **Test** tab can attach an execution to a selected Herdr mission. When it succeeds, you can send the output to the pane and record its receipt in Brain. **Let the linked agent run once** gives that same mission one invocation of the selected published version, through a private temporary directory with JSON input and result files. Its grant expires after 15 minutes or when revoked or the mission closes. The agent can poll its own run and receive just terminal outputs and failures.

## Release gaps

Workflow nodes currently cover manual input, project snapshots, field selection, comparisons and JSON output. The GitHub branch node reads a live commit using the configured connection and a repository already attached to the workflow project. Additional integrations, loops and nested workflows require further implementation. The workflow authoring engine uses local state. Managed EROS persistence and cross-machine workflow scheduling require a separate integration. Existing Brain, Herdr, OpenHands and MCP surfaces are available according to their existing configuration and permissions.

## Verification

Base commit `1c08a7760f7d9ac98864f9b5098a573e913e67a3`. The diff covers the shared workflow contract, server API and state store, Command Center renderer, Electron identity and release configuration, orbital assets, dependency locks and notices.

| Check | Result |
| --- | --- |
| `bun run typecheck` | Exit 0 |
| `bun run test src/server/api.test.ts src/server/store.test.ts src/server/brain/engine.test.ts src/renderer/src/command-center/themes.test.ts scripts/releaseAuto.test.ts` | Exit 0, 52 tests |
| `pnpm exec vitest run scripts/notices.test.ts` in a frozen pnpm install | Exit 0, 8 tests |
| `bun run build:electron` | Exit 0 |
| `electron-builder --linux dir --x64 --publish never` with the local Electron 45.5.0 distribution and isolated output | Exit 0, unpacked executable, ASAR, and notices present |
| Chromium on `http://127.0.0.1:34917` and native Electron using separate local state | Exit 0 in both. Validated and published a connected graph, ran the draft and published version, inspected persisted output `0`, and received a Brain plan. |

The screenshot in the README shows the isolated Chromium run. Herdr 0.9.5 was present, and its CLI help was inspected. External EROS, OpenHands, MCP and Herdr execution, sign-off by the full CI matrix, and signed or installable release artifacts were outside the verified paths.

### Generate a graph from a Brain brief

For a project with n8n authoring enabled, configure `KEPLER_N8N_MODEL_URL` as the base URL of an OpenAI-compatible API (including its API prefix), `KEPLER_N8N_MODEL` as its model ID, and optionally `KEPLER_N8N_MODEL_KEY`. The chosen provider receives the brief. Project credentials and environment variables stay in Kepler.

From Brain, choose **Draft workflow** to carry the brief into Workflows. Name the draft and select **Generate inactive draft**. The model can generate a connected graph of branches, literal field assignments and pass-through nodes between the project webhook and its response. Administrators can extend the graph in the n8n editor. Inspect the graph before testing and verify the resulting version before publishing.
