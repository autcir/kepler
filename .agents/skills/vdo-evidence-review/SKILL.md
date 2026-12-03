---
name: vdo-evidence-review
description: Review a VDO mission's Git diff, terminal evidence, and browser results before human sign-off or GitHub delivery.
---

Check the mission base SHA and compare the actual worktree against it. Include untracked files from Git status. Inspect the patch for scope and replay the key commands and acceptance steps. Use the actual process exit codes and observed UI behavior. Treat terminal summaries and completion text as agent reports.

Report findings with file and line, including changes outside the requested scope. Keep an unverified check open. Record the decision separately from the evidence and identify the intended GitHub repository, target branch and head branch before PR delivery.
