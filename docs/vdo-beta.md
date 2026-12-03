# VDO beta on Arch and Omarchy

Download the x86_64 Arch package or AppImage from [Releases](https://github.com/autcir/vdo/releases). Verify the files with SHA256SUMS. Install the Arch package with `sudo pacman -U ./vdo-0.1.5_beta.1-1-x86_64.pkg.tar.zst`, or make the AppImage executable and launch it. Search for VDO in Omarchy's application launcher after installing the Arch package.

1. Choose **Open project** and select a local folder. The editor remembers the folder. **New file** creates a file in the current folder. **Search project** uses ripgrep from your PATH.
2. Open **Tasks** for package scripts and Docker Compose. Projects still need their own language runtimes and dependencies. Docker and GitHub CLI are optional.
3. For an agent, attach a committed Git checkout with **Ask an agent**. Start Herdr and sign in to a supported agent CLI. Choose the CLI in VDO. The app creates a separate worktree for the mission.
4. For browser QA, open the project's localhost address in **Browser**. Choose **Allow local agent**, then **Copy MCP configuration**. Add the copied command and arguments to a trusted MCP client on this machine with Node.js available. The included bridge supports inspect, click, fill and screenshot on the authorized preview. Revoke access to stop tool calls.

Editing local files does not require a VDO account. Agent providers and remote tools have their own sign-in and network requirements. The beta includes native Linux builds, local project tools and the bundled browser MCP bridge. Project-wide LSP, a general terminal, an in-app third-party marketplace and automatic updates are outside this build.

For GitHub context, see the [official GitHub MCP read-only configuration](https://github.com/github/github-mcp-server/blob/main/docs/server-configuration.md). Browse the [official MCP Registry](https://github.com/modelcontextprotocol/registry) for tools and review the publisher, runtime command and permissions before enabling them in your agent client. VDO's [team guide](vdo-team.md) covers skills and mission reviews.

Report a problem with the VDO version, distro, install format and reproduction steps at [GitHub Issues](https://github.com/autcir/vdo/issues). Keep credentials, private paths and browser access files out of the report.

## Candidate 0.1.5-beta.2

In **Editor → Git diff**, save the current file, stage it, review the staged diff and enter a commit message. **Push branch** sends committed changes to the same branch on `origin` after confirmation. VDO requires a refreshed staged diff if the index changes before commit.

In **Editor → Tasks → Open local shell**, the Linux terminal starts in the selected workspace. **Code suggestions** in JavaScript and TypeScript files queries the local TypeScript language server on your PATH. Install `typescript-language-server` and an upstream-supported TypeScript version to enable it.

In **GitHub & Docker → MCP Registry**, search the official registry. VDO shows active entries and lets you copy an advertised HTTPS endpoint. Configure and authorize the endpoint in your MCP client.

The candidate still needs managed third-party extension installation, wider language and editor support, automatic updates, and verification of GitHub pull request delivery.

## Candidate 0.1.5-beta.3

- **Git diff → Open GitHub pull request** checks that the current commit is pushed to the chosen branch on the GitHub origin, then creates the PR with GitHub CLI after confirmation. The previous Review workflow remains available for agent delivery.
- **GitHub & Docker → MCP Registry → Remote MCP connection** saves one HTTPS endpoint in the workspace, verifies the tool list, and disconnects it on demand. A saved token is cleared when the endpoint changes unless you explicitly add another token. The browser bridge and agent-specific MCP setup are separate.
- **Go to definition** opens JavaScript and TypeScript definitions inside the current project through the configured language server.
- **GitHub & Docker → Updates** checks the public release channel and links to a newer compatible installer. Installation remains manual.

The candidate still requires an end-to-end live GitHub PR check, a third-party MCP runtime and installation manager, an Open VSX extension host, and signed automatic updates.

## Candidate 0.1.5-beta.4

For a direct Codex mission on a local Git repository, verify an anonymous public HTTPS MCP endpoint in **GitHub & Docker → MCP Registry**. In the mission, choose **Run directly**, select **Codex CLI**, open **MCP tools for this mission**, and check the tools to expose. Only the selected tools are passed to this Codex process. Use **Capture** in the terminal if Codex requests input, then choose **Allow once** or **Deny** for the visible tool prompt. Disconnecting the endpoint prevents new missions from selecting it. Stop a running mission to end its access.

This flow supports anonymous Streamable HTTP. Agent-side credentials and third-party executable installs require a separate runtime integration.

With Herdr running and Codex signed in, replay the anonymous MCP test with `node --import tsx scripts/vdo-live-herdr.mjs --mcp`.

## Candidate 0.1.5-beta.5

- **GitHub & Docker → Open VSX extensions** searches Open VSX and manages extensions in a separate VSCodium profile. Install VSCodium with its `codium` command on PATH. Use **Open project in VSCodium** to run these extensions. The built-in CodeMirror editor continues to handle the same project files.
- Direct Codex missions can use a verified remote MCP that requires a bearer token. Give Herdr a dedicated `VDO_MCP_…` environment variable and specify its name in the mission. The token for VDO's connection check remains in the VDO vault. VDO passes the variable name to Codex and leaves its value out of command arguments and logs.
- **Verify and install** replaces the per-user Linux x86_64 AppImage after GitHub CLI verifies an immutable VDO release and its exact AppImage. The previous binary is backed up. Enable automatic installation from **Updates** to check on startup and every six hours. Restart VDO when ready. Packages installed through pacman continue to update through pacman. The beta channel looks for beta and stable releases. The stable channel looks for stable releases.

- JavaScript and TypeScript use `typescript-language-server`. Rust code suggestions and definitions use `rust-analyzer` on PATH.

Native CodeMirror extension execution, generic stdio MCP package installation and a live GitHub PR publication check remain outside the candidate.
