// Français: machine-translated first pass, awaiting review by a native speaker (see ../../REVIEW.md).
// Product names stay as they are: Kepler, Kepler Agent, Captain, Capy, Convex, Slack, Asana. Vous, as macOS and iOS use.
// French counts 0 and 1 as singular, so {count} = 0 picks one.
import type { Area } from '..';
import type en from '../en/notices';

export default {
  'notice.agent.question': '{agent} a une question · {where}',
  'notice.agent.failed': '{agent} a échoué · {where}',
  'notice.agent.finished': '{agent} a terminé · {where}',
  'notice.chat.finished': 'Le chat a répondu · {where}',
  'notice.chat.failed': 'Le chat a échoué · {where}',
  'notice.outputs': { one: '{count} résultat prêt', other: '{count} résultats prêts' },
  'notice.likedComment': '{author} a aimé votre commentaire sur {title}',
  'notice.likedTask': '{author} a aimé votre tâche',
  'notice.reacted': '{author} a réagi {reactions} · {where}',
  'notice.assigned': '{author} vous a assigné',
  'notice.on': '{author} sur {title}',
  'notice.reply': '{author} · réponse dans {where}',
  'notice.groupMessage': '{author} · message de groupe',
  'notice.thread': '{author} · fil dans {where}',
  'notice.where': '{author} · {where}',
  'notice.many': { one: '{count} nouveauté dans la boîte de réception', other: '{count} nouveautés dans la boîte de réception' },
  'notice.andMore': '{names} et d’autres',
  'notice.signIn.title': 'Nouvelle connexion à Kepler',
  'notice.signIn.body': '{device} s’est connecté {when}. Ce n’était pas vous ? Vérifiez dans Réglages › Appareils.',
  'notice.signIn.newDevice': 'Un nouvel appareil',
} satisfies Area<typeof en>;
