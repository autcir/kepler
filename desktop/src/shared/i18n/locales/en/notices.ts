// Notifications: an Inbox arrival on the Mac and in a phone push (src/shared/inboxNotice.ts), and a new sign-in.
// {agent} is the agent's own name and {where} the channel or project, both from the item.
export default {
  'notice.agent.question': '{agent} has a question · {where}',
  'notice.agent.failed': '{agent} failed · {where}',
  'notice.agent.finished': '{agent} finished · {where}',
  'notice.chat.finished': 'Chat replied · {where}',
  'notice.chat.failed': 'Chat failed · {where}',
  'notice.outputs': { one: '{count} output ready', other: '{count} outputs ready' },
  'notice.likedComment': '{author} liked your comment on {title}',
  'notice.likedTask': '{author} liked your task',
  'notice.reacted': '{author} reacted {reactions} · {where}',
  'notice.assigned': '{author} assigned you',
  'notice.on': '{author} on {title}',
  'notice.reply': '{author} · reply in {where}',
  'notice.groupMessage': '{author} · group message',
  'notice.thread': '{author} · thread in {where}',
  'notice.where': '{author} · {where}',
  'notice.many': { one: '{count} new in Inbox', other: '{count} new in Inbox' },
  'notice.andMore': '{names} and more',
  'notice.signIn.title': 'New sign-in to Kepler',
  'notice.signIn.body': '{device} signed in {when}. Not you? Review it in Settings › Devices.',
  'notice.signIn.newDevice': 'A new device',
} satisfies Record<string, import('../../types').Message>;
