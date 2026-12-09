// Reactions others left on your Slack messages and Asana comments or tasks: one Inbox item per message,
// named after whoever reacted (the newest first), and what counts as a new reaction between syncs.
import { emojiChar } from './emoji';
import { t } from './i18n';

export interface ItemReaction { name: string; image?: string; by: { name: string; avatar?: string }[] }

/** Everyone who reacted, each once, in the order they appear. */
export function reactors(reactions: readonly ItemReaction[]): { name: string; avatar?: string }[] {
  const out = new Map<string, { name: string; avatar?: string }>();
  for (const r of reactions) for (const p of r.by) if (!out.has(p.name)) out.set(p.name, p);
  return [...out.values()];
}

/** "Ana", "Ana and Ben", or "Ana and 3 others", with `lead` first when they reacted. */
export function reactorLabel(reactions: readonly ItemReaction[], lead?: string): string {
  const names = reactors(reactions).map((p) => p.name);
  const order = lead && names.includes(lead) ? [lead, ...names.filter((n) => n !== lead)] : names;
  if (order.length <= 2) return order.join(' and ');
  return `${order[0]} and ${order.length - 1} others`;
}

/**
 * Slack's hover line for one reaction: "You, Ana and Ben reacted with :eyes:", ending in "and 3 others"
 * past six people or when Slack didn't name everyone.
 */
export function reactedWith(r: { name: string; count: number; mine?: boolean; names?: readonly string[] }): string {
  const named = [...(r.mine ? [t('inbox.you')] : []), ...(r.names ?? [])].slice(0, 6), emoji = `:${r.name}:`;
  if (!named.length) return r.count > 1 ? t('inbox.reacted.people', { count: r.count, emoji }) : t('inbox.reacted.someone', { emoji });
  const others = r.count - named.length;
  if (r.mine && named.length === 1 && others <= 0) return t('inbox.reacted.you', { emoji });
  const people = others > 0 ? [...named, t('inbox.reacted.others', { count: others })] : named;
  const who = people.length > 1 ? t('inbox.list.two', { a: people.slice(0, -1).join(t('inbox.list.sep')), b: people[people.length - 1]! }) : people[0]!;
  return t('inbox.reacted.by', { count: named.length + Math.max(0, others), who, emoji });
}

/** Who a label made by reactorLabel leads with, when they still reacted. */
export const labelLead = (label: string, reactions: readonly ItemReaction[]): string | undefined =>
  reactors(reactions).map((p) => p.name).find((n) => label === n || label.startsWith(`${n} and `));

/** Each emoji-and-person pair in `next` that isn't in `prev`, in order. */
export function newReactions(prev: readonly ItemReaction[], next: readonly ItemReaction[]): { name: string; person: string }[] {
  const had = new Set(prev.flatMap((r) => r.by.map((p) => `${r.name}\n${p.name}`)));
  return next.flatMap((r) => r.by.filter((p) => !had.has(`${r.name}\n${p.name}`)).map((p) => ({ name: r.name, person: p.name })));
}

/** The reactions as text for notifications: each emoji once, custom ones as :name:. */
export const reactionText = (reactions: readonly Pick<ItemReaction, 'name'>[]): string => reactions.map((r) => emojiChar(r.name) ?? `:${r.name}:`).join(' ');
