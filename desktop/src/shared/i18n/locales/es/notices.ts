// Español: machine-translated first pass, awaiting review by a native speaker (see ../../REVIEW.md).
// Product names stay as they are: Kepler, Kepler Agent, Captain, Capy, Convex, Slack, Asana.
import type { Area } from '..';
import type en from '../en/notices';

export default {
  'notice.agent.question': '{agent} tiene una pregunta · {where}',
  'notice.agent.failed': '{agent} falló · {where}',
  'notice.agent.finished': '{agent} terminó · {where}',
  'notice.chat.finished': 'El chat respondió · {where}',
  'notice.chat.failed': 'El chat falló · {where}',
  'notice.outputs': { one: '{count} resultado listo', other: '{count} resultados listos' },
  'notice.likedComment': 'A {author} le gustó tu comentario en {title}',
  'notice.likedTask': 'A {author} le gustó tu tarea',
  'notice.reacted': '{author} reaccionó con {reactions} · {where}',
  'notice.assigned': '{author} te asignó una tarea',
  'notice.on': '{author} en {title}',
  'notice.reply': '{author} · respuesta en {where}',
  'notice.groupMessage': '{author} · mensaje de grupo',
  'notice.thread': '{author} · hilo en {where}',
  'notice.where': '{author} · {where}',
  'notice.many': { one: '{count} nuevo en la bandeja de entrada', other: '{count} nuevos en la bandeja de entrada' },
  'notice.andMore': '{names} y más',
  'notice.signIn.title': 'Nuevo inicio de sesión en Kepler',
  'notice.signIn.body': '{device} inició sesión {when}. ¿No fuiste tú? Revísalo en Ajustes › Dispositivos.',
  'notice.signIn.newDevice': 'Un dispositivo nuevo',
} satisfies Area<typeof en>;
