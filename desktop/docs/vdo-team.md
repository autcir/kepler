# VDO team pilot

Use the real `autcir/vdo` checkout. In VDO create a project and use **Repositories → Attach Local Workspace** to select the clone, select it in the new mission composer and choose Codex CLI. The runtime starts a Herdr workspace for the mission and records its native pane, source branch, base SHA and detached worktree. The worktree starts from the committed HEAD, so publish or explicitly commit changes you want another agent to see before starting a new mission.

## First launch on a new clone

Run `herdr status server --json` to check the local runtime. Open Codex CLI once from the clone and review its folder trust prompt. Select **Trust and continue** if you trust the checkout. Then start a new mission in VDO. If Herdr reports `agent_not_ready`, check whether Codex needs a folder trust decision or sign-in. VDO starts agents only after Herdr reports the CLI ready.

## Mission sequence

1. Ask V08 and V02 to inspect the Herdr adapter against the installed CLI and make one bounded correction. Capture the pane output and collect the Git summary in Review.
2. Ask V03 and V07 to verify one developer-facing bug on the built app. Open the real local server in Browser. Allow local agent access and attach the tools to the prompt for that pane. Revoke access after the run. Record what you saw before and after the patch.
3. Ask V09 to review the actual diff and replay the recorded checks. An approved diff can be committed on a named branch and submitted as a PR by the reviewer.

Keep the mission open if a check could not run. Record package versions and exit codes alongside the Git base and screenshots. Test scope, signed-in state and the target URL belong with browser evidence.

## Live reconnect check

With Herdr running and Codex CLI authenticated, run `node --import tsx scripts/vdo-live-herdr.mjs` from the repository root. It opens a workspace with isolated VDO state, starts Codex on a real worktree, restarts the backend and verifies that the same pane answers. It closes the pane and prints the location of the evidence. The mission makes no edits.

## Tool selection

- The repository profile is AGENTS.md at the mission SHA. It lists entry points, official source categories and acceptance requirements for agents.
- Use one skill per repeatable workflow where the CLI supports skills. The repo includes `vdo-herdr-lifecycle`, `vdo-browser-qa` and `vdo-evidence-review` under `.agents/skills/`. Their revision follows the mission SHA.
- The [official GitHub MCP configuration](https://github.com/github/github-mcp-server/blob/main/docs/server-configuration.md) supports read-only mode and scoped toolsets. Start with repository, issue, pull request and Actions reads. Connection and permissions are managed by the operator's agent CLI.
- The [MCP specification](https://modelcontextprotocol.io/specification/latest) defines the tool and resource contracts. Browser control in this pilot is the local VDO capability handed off via curl.
- For UI acceptance use real Electron and the [Playwright trace workflow](https://playwright.dev/docs/trace-viewer) when an automated flow needs replayable diagnostics.

## Browser MCP for a compatible client

Copy the temporary `curl.conf` path from the browser tool handoff. Configure a local stdio server with command `node` and arguments `/absolute/path/to/vdo/scripts/vdo-browser-mcp.mjs` and the temporary config path. The server exposes `inspect`, `click`, `fill` and `screenshot` for the same approved localhost preview. Revoke access to invalidate both the curl and MCP sessions. Use a fresh config path when the next mission opens a different preview.

The twelve engineering roles and their acceptance criteria live in `src/server/brain/verticals.ts`. Activate a role when it has a concrete handoff or a check to run.
