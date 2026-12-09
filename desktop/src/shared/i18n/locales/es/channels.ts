// Español: machine-translated first pass, awaiting review by a native speaker (see ../../REVIEW.md).
import type { Area } from '..';
import type en from '../en/channels';

export default {
  'channels.title': 'Canales de Slack',
  'channels.loading': 'Cargando canales…',
  'channels.none': 'Ningún canal coincide con “#{query}”',
  'channels.empty': 'Aún no estás en ningún canal de Slack',
  'channels.private': 'Canal privado',
  'channels.noPrivate': 'Los canales privados necesitan el permiso groups:read de Slack. Vuelve a conectar Slack en Ajustes para verlos.',
} satisfies Area<typeof en>;
