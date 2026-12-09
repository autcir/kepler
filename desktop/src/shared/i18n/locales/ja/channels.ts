// 日本語: machine-translated first pass, awaiting review by a native speaker (see ../../REVIEW.md).
import type { Area } from '..';
import type en from '../en/channels';

export default {
  'channels.title': 'Slack チャンネル',
  'channels.loading': 'チャンネルを読み込み中…',
  'channels.none': '「#{query}」に一致するチャンネルはありません',
  'channels.empty': 'まだどの Slack チャンネルにも参加していません',
  'channels.private': 'プライベートチャンネル',
  'channels.noPrivate': 'プライベートチャンネルには Slack の groups:read 権限が必要です。設定で Slack を再接続すると表示されます。',
} satisfies Area<typeof en>;
