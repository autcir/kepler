---
name: vdo-browser-qa
description: Exercise the real VDO web or desktop flow using an embedded localhost preview and produce before-and-after browser evidence.
---

Use the real backend and renderer with an isolated state file for first-run or destructive-flow checks. Open its localhost origin in VDO Browser and explain which UI state is under test. For a Herdr agent, grant local access in Browser and attach the tools to its prompt.

Record the observed behavior before changing code. Build the actual mission worktree and re-run the same UI steps against the new build. Record the URL, build SHA and observed results. Save useful screenshots before revoking access, since revocation clears the temporary browser files. Keep the curl config and any credentials out of evidence. Use the [Playwright trace workflow](https://playwright.dev/docs/trace-viewer) when the task needs repeatable automated browser checks.
