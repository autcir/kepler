// Deutsch: machine-translated first pass, awaiting review by a native speaker (see ../../REVIEW.md).
// Product names stay as they are: Kepler, Kepler Agent, Captain, Capy, Convex, Slack, Asana.
import type { Area } from '..';
import type en from '../en/notices';

export default {
  'notice.agent.question': '{agent} hat eine Frage · {where}',
  'notice.agent.failed': '{agent} ist fehlgeschlagen · {where}',
  'notice.agent.finished': '{agent} ist fertig · {where}',
  'notice.chat.finished': 'Chat hat geantwortet · {where}',
  'notice.chat.failed': 'Chat ist fehlgeschlagen · {where}',
  'notice.outputs': { one: '{count} Ergebnis bereit', other: '{count} Ergebnisse bereit' },
  'notice.likedComment': '{author} gefällt dein Kommentar zu {title}',
  'notice.likedTask': '{author} gefällt deine Aufgabe',
  'notice.reacted': '{author} hat mit {reactions} reagiert · {where}',
  'notice.assigned': '{author} hat dir eine Aufgabe zugewiesen',
  'notice.on': '{author} zu {title}',
  'notice.reply': '{author} · Antwort in {where}',
  'notice.groupMessage': '{author} · Gruppennachricht',
  'notice.thread': '{author} · Thread in {where}',
  'notice.where': '{author} · {where}',
  'notice.many': { one: '{count} neu im Posteingang', other: '{count} neu im Posteingang' },
  'notice.andMore': '{names} und weitere',
  'notice.signIn.title': 'Neue Anmeldung bei Kepler',
  'notice.signIn.body': '{device} hat sich {when} angemeldet. Nicht du? Prüfe es unter Einstellungen › Geräte.',
  'notice.signIn.newDevice': 'Ein neues Gerät',
} satisfies Area<typeof en>;
