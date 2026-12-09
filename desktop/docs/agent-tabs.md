# yoji Agent tabs (Mac)

How the tabs across the ⌘J panel behave. The code is `src/renderer/src/agentTabs.ts`; the tests are `src/renderer/src/agentTabs.test.ts`. The phone app has no tabs.

## The tab set

- The tabs are an ordered list of open chats. **New chat is a tab too** while any other tab is open. There is at most one New chat tab.
- A tab shows the chat's title, a spinner while yoji works in it, and a blue dot for a reply you haven't seen. The New chat tab reads "New chat". While it's the one open and a question you asked from it is on its way, it reads that question.
- The strip shows only when there are two or more tabs. One tab, or a new chat with nothing else open, draws no strip, so the panel looks as it did before tabs.
- The tabs and what you've seen are kept in this Mac's localStorage (`yoji.agentTabs`), for this Mac only. Every chat itself stays in Convex until you delete it in History.

## Entry paths

| You | What happens to the tabs |
| --- | --- |
| Send the first question with nothing else open | That chat becomes the only tab (no strip). |
| New chat (the button or ⌘N) | A New chat tab is added at the end and opened, and the chat you were in stays a tab. If there's already a New chat tab, it opens that one instead of adding a second. |
| Click a tab | Opens that chat. Nothing else changes, and New chat stays a tab. |
| Open a chat from History | It opens. If it isn't a tab, it's added at the end. The other tabs, New chat included, stay. |
| Send a question from the New chat tab | The New chat tab becomes that chat's tab in the same place. This holds even if you moved to another tab before the server answered: you stay where you are. |
| Close the panel and open it again (⌘J, the sidebar's Ask yoji row, Esc, ×) | Tabs and the open chat are exactly as you left them. |
| Minimize | One pill per tab: the open chat's pill on the right, the others to its left in tab order, each with its mark. New chat has its own pill. Clicking a pill opens that chat in the panel. |
| Relaunch | The tabs come back in the same order. The panel opens on New chat, as it always has: its existing tab if there is one, otherwise a New chat tab is added at the end (only when other tabs exist). |

In flight and the Agents list don't open yoji Agent chats, so they don't touch these tabs.

## Order

Tabs keep the order they were opened in. A new tab goes at the end. A chat started from New chat takes New chat's place.

## Closing

- × on a tab closes the tab only. The chat stays in History.
- Closing the tab you're in opens its right neighbour, else its left, else a new chat with no strip.
- Closing the New chat tab keeps its unsent draft for the next New chat.
- Deleting a chat in History closes its tab too.

## Limits

- At most 5 chat tabs. New chat doesn't count toward the 5.
- Opening a sixth chat closes the oldest chat tab, never the one you're in or the one being opened, and never New chat. A chat that starts in the background (a question sent from New chat after you moved on) follows the same rule.

## Where a chat opens

- Every chat keeps its place for the session, in memory on this Mac: either its end, or the message at the top of the view and how far it sits from the top. A message rather than a scroll offset, so the place still holds after the chat loads, lays out or grows differently the next time.
- Opening a chat (a tab, History, a pill, a recent-chat chip, or ⌘J on the chat you had open) puts it back at its place before it paints. It never shows the top of the transcript and never glides down to the end. Until you touch the list or something new lands, it stays held there while it lays out.
- A chat left at its end opens at its end and follows what arrives. A chat left scrolled up opens on the same message, with Jump to latest, and what arrives doesn't move it.
- A chat you haven't opened yet this session starts at its end. Places don't survive a relaunch.
- Chats on the Agents page (the agent, Captains and Capy chats) keep their place the same way, in the same store, whether you switch chats there or leave the page and come back. An agent chat left on a message that has since folded under "earlier messages" opens unfolded down to it. A Captain chat left on a message from a page loaded by scrolling to the top opens at its end, since that page isn't kept.
- The rules are in `src/shared/chatScroll.ts` (`placeOf`, `placeTop`, `chatPlaces`) and `src/renderer/src/chatPlace.ts` (`useChatPlace`, used by the panel and every Agents page pane); the tests are in `src/shared/chatScroll.test.ts` and `src/renderer/src/chatPlace.test.ts`.
