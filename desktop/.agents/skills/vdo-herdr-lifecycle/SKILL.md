---
name: vdo-herdr-lifecycle
description: Verify or implement VDO mission startup, prompt dispatch, capture, reconnect, or shutdown against the installed Herdr runtime.
---

Check the installed version and use `herdr status server --json` before testing. In Herdr 0.9.5, discover panes with `herdr pane list`, start agents with `herdr agent start`, and capture terminal output with `herdr pane read`. Read the installed command's help for flags and the [official CLI reference](https://herdr.dev/tui/docs/cli-reference/) for behavior.

Use a separate mission worktree and record its SHA and native pane ID. Capture the start acknowledgement, then send a bounded task and observe its result separately. Terminal transcripts can echo prompts, so verify a file change from Git or match a distinct final output line. Stop only the pane created for the test and verify shutdown. Preserve dirty worktrees for review.
