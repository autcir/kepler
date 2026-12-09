// The /privacy page (http.ts). Every deployment serves it, and it is the page Google's OAuth verification and Slack's app
// review read, so it names every service that receives data and what each one gets. Keep it in step with the code: a new
// outbound call to another service needs a line here.

import { FLOWER } from './flower';
import { CANVAS_NAME } from '../src/shared/canvasAgent';

export interface Recipient { name: string; receives: string }

export const UPDATED = 'November 25, 2026';

export const INTRO = 'VDO is a personal workspace for your tasks, calendar, inbox, documents and agents. This page covers the VDO deployment that served it: one person’s own backend, running on Convex. The VDO apps have no ads, no analytics and no tracking, and VDO never sells your data. To do its work it sends some of your data to other services, and every one of them is listed below.';

export const KEPT = 'Everything VDO keeps lives in this deployment’s database: your account (an owner account with no password, and a session for each device you sign in on; claim and pairing codes are kept only as hashes), your tasks, documents, calendar plans and settings, and copies of what it syncs from the accounts you connect. Account tokens and API keys are encrypted before they are stored.';

export const SHARED = 'Apart from Convex, each service below receives data only when you connect it or use the feature that needs it. What a service does with the data it receives is covered by its own privacy policy.';

export const RECIPIENTS: Recipient[] = [
  {
    name: 'Convex',
    receives: 'Hosts this deployment’s database, files and functions, so it stores everything above. The owner can instead run the deployment on a server of their own with Convex’s open source backend.',
  },
  {
    name: 'Google',
    receives: 'When you connect Google Calendar, VDO reads your calendars and their events, and your Google account’s email address to label the connection. It sends Google the events you create, change or delete in VDO.',
  },
  {
    name: 'Slack',
    receives: 'When you connect Slack, VDO reads your mentions, your direct messages and the threads around them, the names of channels and people, custom emoji, and files shared in those conversations. It sends Slack the messages, replies, reactions and files you send from VDO.',
  },
  {
    name: 'Asana',
    receives: 'When you connect Asana, VDO reads your tasks, their comments and likes, and the names and photos of people in your workspaces. It sends Asana the comments, edits, likes and attachments you make in VDO.',
  },
  {
    name: 'Expo and Apple',
    receives: 'When the VDO phone app has notifications on, each new inbox item, agent replies included, goes through Expo’s push service, which hands it to Apple to deliver to your phone. A notification carries the item’s title (who sent it and where), the first 220 characters of its text, your unread count, and ids that tell the phone which notifications to clear. Expo also receives the phone’s push token.',
  },
  {
    name: 'Your model provider',
    receives: `VDO uses a language model only when you connect one in Settings → Models: Anthropic, OpenAI, or an OpenAI compatible server you name, such as OpenRouter, Ollama or LM Studio. With an ${CANVAS_NAME} connection, it can also use the model ${CANVAS_NAME} provides. Task drafts, Captain summaries and VDO Agent send that model your request with the text it needs: the inbox item, the document excerpt or the Captain message, or the tasks, events, inbox items and documents VDO Agent reads to answer you. Requests to OpenAI ask it not to store them.`,
  },
  {
    name: 'Agents and tools you connect',
    receives: `Capy, ${CANVAS_NAME}, and any MCP server you add under Settings → MCP servers receive the messages and files you send them, and the arguments of each tool call VDO Agent makes to them. When Slack or Asana is connected through ${CANVAS_NAME}, VDO reads and writes them through ${CANVAS_NAME}’s service instead of directly.`,
  },
  {
    name: 'GitHub',
    receives: 'Release builds of the Mac app check GitHub for updates. Those requests carry your IP address and the app’s version, and nothing from your workspace.',
  },
];

export const WEBSITE = 'The project is published at github.com/autcir/vdo. GitHub handles visits under its own privacy policy.';

export const DELETING = 'Disconnect an account in Settings to delete everything VDO synced from it. Removing a model provider, an agent or a tool server deletes its key. Remove a phone in Settings → Devices to stop its notifications. The owner can delete the whole deployment from Convex at any time.';

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function privacyPage(): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Privacy · VDO</title>
<style>
:root{color-scheme:light dark;--bg:#fff;--fg:#1b1b1f;--muted:#6b6f76;--line:#e6e6e9;--acc:#E44DE4}
@media (prefers-color-scheme:dark){:root{--bg:#121214;--fg:#ececef;--muted:#8a8f98;--line:#26262b;--acc:#FF6FFF}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 -apple-system,BlinkMacSystemFont,"SF Pro Text","Inter",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:640px;margin:0 auto;padding:56px 24px 72px}
.mark{display:block;fill:var(--acc);margin-bottom:18px}
h1{margin:0 0 16px;font-size:24px;font-weight:600;letter-spacing:-.02em}
h2{margin:40px 0 10px;font-size:16px;font-weight:600;letter-spacing:-.01em}
p{margin:0 0 12px}
dl{margin:20px 0 0;border-top:1px solid var(--line)}
dl div{padding:16px 0;border-bottom:1px solid var(--line)}
dt{font-weight:600;margin-bottom:4px}dd{margin:0;color:var(--muted)}
.updated{margin-top:40px;font-size:13px;color:var(--muted)}
</style></head><body><main>${FLOWER}<h1>Privacy</h1>
<p>${escape(INTRO)}</p>
<h2>What VDO keeps</h2>
<p>${escape(KEPT)}</p>
<h2>Who receives your data</h2>
<p>${escape(SHARED)}</p>
<dl>${RECIPIENTS.map((r) => `<div><dt>${escape(r.name)}</dt><dd>${escape(r.receives)}</dd></div>`).join('')}</dl>
<h2>The VDO project website</h2>
<p>${escape(WEBSITE)}</p>
<h2>Deleting your data</h2>
<p>${escape(DELETING)}</p>
<p class="updated">Last updated ${escape(UPDATED)}</p>
</main></body></html>`;
  return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
