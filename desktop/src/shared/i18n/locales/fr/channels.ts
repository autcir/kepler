// Français: machine-translated first pass, awaiting review by a native speaker (see ../../REVIEW.md).
import type { Area } from '..';
import type en from '../en/channels';

export default {
  'channels.title': 'Canaux Slack',
  'channels.loading': 'Chargement des canaux…',
  'channels.none': 'Aucun canal ne correspond à « #{query} »',
  'channels.empty': 'Vous n’êtes encore dans aucun canal Slack',
  'channels.private': 'Canal privé',
  'channels.noPrivate': 'Les canaux privés nécessitent l’autorisation groups:read de Slack. Reconnectez Slack dans Réglages pour les afficher.',
} satisfies Area<typeof en>;
