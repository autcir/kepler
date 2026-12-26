# The loop that makes Kepler the centre

- **Started:** 2026-12-26. **Map:** [Kepler is the centre, and one sentence is enough](https://github.com/autcir/kepler/issues/434).
- **Why:** [decision 0056](../decisions/0056-the-owner-talks-to-kepler.md). The owner asked for the work to go on without stopping for a question that has a sensible answer.

## One turn of the loop

1. Take the first open row below. Read this file and `git log -5` first: they are the memory of the loop.
2. Write the test that is red today, then the change.
3. Run the checks of the part that changed, then the whole gate in CI.
4. Use it twice: **as a person**, in a real browser at 1440 and 390 pixels, with no error in the console, and **as Kepler**,
   by one sentence in the chat with a real model, looking afterwards at what is really in the database or on the page.
5. Give it a mark. Below 9 the row stays open, with what is missing written in it.
6. Commit, push to `dev`, write the result in the row, and start again.

The loop ends when every row is at 9 or more with its proof. It never waives a person's button for money, signatures,
messages to others, deletions and releases: a row that needs one is left ready, and the loop takes the next.

## Rows

| # | What the owner can do | Proof | Mark |
| --- | --- | --- | --- |
| 1 | The chat over every project tells the truth: orders that wait are said, the header and the model shown are the ones in use | `chat_no_empty_run`, `ContextBar.test.tsx`. Asked with a real model: a project was described as idle with nothing waiting, and its work as merged in `dev`, both true in the database | 9 |
| 2 | Over every project Kepler looks things up with its own tools, not only from a summary | `mcp.rs` with the server that only reads. Asked with a real model over every project: the orders that passed and their reviews were right. The branch was wrong until the block of the projects said it | 9 |
| 3 | An agent at work opens from the chat: what it does now, its steps, and the same page afterwards | `tool_outputs`, `AgentsNow.work.test.tsx`. Seen in a browser at 1440 and 390 while agents worked. Missing: the model that works, in place of nothing when the order says "auto" | 8 |
| 4 | Every agent, wherever it runs, is in one list under its project | open: workers and reviewers of Kepler have their row under their project; those of other machines are not checked |  |
| 5 | Orders wait for each other when a job has steps | `an_order_waits_for_the_ones_it_names`. Four real jobs of two orders: the second started from the work of the first | 9 |
| 6 | Kepler tries a change to itself on fixed orders, keeps it only if it repairs and breaks nothing, and goes back by itself | open | |
| 7 | What Kepler learns about the owner and the projects goes into the Brain, and can be read and corrected there | open | |
| 8 | A sentence moves the browser of the agents and the programs of the computer, at the level the owner chose | open | |
| 9 | The voice does the same as the chat, in the same conversation | open | |
| 10 | A whole job from one sentence: project, team, orders, agents at work, review, report | `chat_open_and_start`, `chat_leads`. Four real jobs, each from one sentence, on a test server: project, `dev`, two agents, two reviews, work on `dev`; the outcome came back to the chat, with its branch in the last one. Two earlier jobs failed, and their defects are repaired. Missing: the same on the owner's computer | 8 |
