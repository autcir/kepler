# 0057: Folders of projects

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

The sidebar listed every project in one column. With more than twenty projects nobody finds one, and an owner who
tried to tidy the list deleted a project that was in use.

## Decision

- A folder holds projects and other folders, two levels deep: a folder, and folders inside it. A project is in one
  folder or in none.
- Folders belong to the organization and are kept by the server, so every computer shows the same list. Which folders
  are open is kept by the browser.
- A folder is only a place in the list. It gives no permission, moves no files, and a private project in a folder
  stays hidden from who may not see it.
- Removing a folder removes nothing else: its projects and folders move to where it was. An agent can make a folder
  and place projects in it, and cannot remove one.

## Consequences

- The routes are in the contract, so Kepler can tidy the list when asked in chat.
- A third level is refused by the server. Goals and tasks already divide the work inside a project.
