// Deutsch: machine-translated first pass, awaiting review by a native speaker (see ../../REVIEW.md).
import type { Area } from '..';
import type en from '../en/channels';

export default {
  'channels.title': 'Slack-Channels',
  'channels.loading': 'Channels werden geladen…',
  'channels.none': 'Kein Channel passt zu „#{query}“',
  'channels.empty': 'Du bist noch in keinem Slack-Channel',
  'channels.private': 'Privater Channel',
  'channels.noPrivate': 'Private Channels brauchen die Slack-Berechtigung groups:read. Verbinde Slack in den Einstellungen neu, um sie zu sehen.',
} satisfies Area<typeof en>;
