// The two-line notification for an Inbox arrival, shared by the Mac app's notifications and the
// backend's phone pushes: who and where on top, what they said below, like Slack's own. Pushes are written in each
// phone's language, so every function here takes the translator to write with.
import { chatKey } from './agents';
import { plainKey } from './agentsPanel';
import { t, type Translate } from './i18n';
import { plainText, slackLinkLabels } from './markdown';
import { reactionText } from './inboxReactions';
import type { InboxItem } from './integrations';
import { CANVAS, CANVAS_NAME } from './canvasAgent';

export const inThread = (item: Pick<InboxItem, 'provider' | 'url'>): boolean => item.provider === 'slack' && /[?&]thread_ts=/.test(item.url);

export type NoticeItem = Pick<InboxItem, 'provider' | 'kind' | 'author' | 'title' | 'body' | 'context' | 'url' | 'createdAt' | 'latest' | 'reactions'> & { [CANVAS]?: { outputs: unknown[]; canvasId?: string; chatId?: string } };

export function inboxNotice(i: NoticeItem, tr: Translate = t): { title: string; body: string } {
  const n = notice(i, tr);
  return { ...n, body: slackLinkLabels(n.body) };
}

/** A channel as Slack writes it (#design), or a conversation's kind in lower case after the author. */
const whereOf = (context: string): string => (context.startsWith('#') ? context : context.toLowerCase());

function notice(i: NoticeItem, tr: Translate): { title: string; body: string } {
  if (i.provider === CANVAS) {
    const key = i.kind === 'question' ? 'notice.agent.question' : i.kind === 'failed' ? 'notice.agent.failed' : 'notice.agent.finished';
    const outputs = i[CANVAS]?.outputs.length ?? 0;
    return { title: tr(key, { agent: CANVAS_NAME, where: i.context }), body: plainText(i.body) || (outputs ? tr('notice.outputs', { count: outputs }) : i.title) };
  }
  if (i.kind === 'reaction') {
    if (i.provider === 'asana') return i.body ? { title: tr('notice.likedComment', { author: i.author, title: i.title }), body: i.body } : { title: tr('notice.likedTask', { author: i.author }), body: i.title };
    return { title: tr('notice.reacted', { author: i.author, reactions: reactionText(i.reactions ?? []), where: whereOf(i.context) }), body: i.body || i.title };
  }
  if (i.provider === 'asana') {
    if (i.kind === 'assigned') return { title: tr('notice.assigned', { author: i.author }), body: i.title };
    return { title: tr('notice.on', { author: i.author, title: i.title }), body: i.body || i.title };
  }
  if (i.latest && Math.round(Number(i.latest.ts) * 1000) === i.createdAt) return { title: tr('notice.reply', { author: i.latest.author, where: whereOf(i.context) }), body: i.latest.text };
  if (i.kind === 'dm') return { title: i.context === 'Group message' ? tr('notice.groupMessage', { author: i.author }) : i.author, body: i.body || i.title };
  return { title: tr(inThread(i) ? 'notice.thread' : 'notice.where', { author: i.author, where: whereOf(i.context) }), body: i.body || i.title };
}

/** A plain chat whose reply just finished or failed, as plainChats:list gives it. */
export type PlainNoticeChat = { _id: string; title: string; failed?: boolean; line?: string };

/**
 * A notification for each plain chat whose reply finished or failed while you were away, like an agent chat's: the
 * chat's title on top, the reply's first line below. Its id is the chat's, which a click or tap opens in Agents and
 * which comes down once you open the chat (attention.ts handledIds).
 */
export const plainNotices = (chats: readonly PlainNoticeChat[], tr: Translate = t): { id: string; ids?: string[]; title: string; body: string; chat: string }[] =>
  chats.map((c) => ({ id: c._id, title: tr(c.failed ? 'notice.chat.failed' : 'notice.chat.finished', { where: c.title }), body: plainText(c.line ?? '') || c.title, chat: plainKey(c._id) }));

/**
 * More than three arrivals at once become one summary, which names every item it covers (`ids`) so it comes down once
 * they're all handled. An agent notice carries its chat, which a click or tap opens in Agents.
 */
export function inboxNotices<T extends NoticeItem & { _id: string }>(fresh: T[], tr: Translate = t): { id: string; ids?: string[]; title: string; body: string; chat?: string }[] {
  if (fresh.length > 3) return [{ id: fresh[0]!._id, ids: fresh.map((i) => i._id), title: tr('notice.many', { count: fresh.length }), body: tr('notice.andMore', { names: [...new Set(fresh.map((i) => i.author))].slice(0, 3).join(', ') }) }];
  return fresh.map((i) => {
    const a = i.provider === CANVAS ? i[CANVAS] : undefined;
    return { id: i._id, ...inboxNotice(i, tr), ...(a?.canvasId && a.chatId ? { chat: chatKey({ canvasId: a.canvasId, chatId: a.chatId }) } : {}) };
  });
}
