// The names of the document editor's blocks (documentEditor's BLOCK_COMMANDS on the Mac, the phone toolbar), by block
// id, in the language in use. The commands keep their English labels for search; both apps show these.
import { t, type Key } from './i18n';

const BLOCK_LABELS: Record<string, Key> = {
  text: 'docs.block.text',
  heading1: 'docs.block.heading1',
  heading2: 'docs.block.heading2',
  heading3: 'docs.block.heading3',
  bullet: 'docs.block.bullet',
  ordered: 'docs.block.ordered',
  task: 'docs.block.task',
  quote: 'docs.block.quote',
  code: 'docs.block.code',
  image: 'docs.block.image',
  file: 'docs.block.file',
  page: 'docs.block.page',
  divider: 'docs.block.divider',
  table: 'docs.block.table',
  rowBelow: 'docs.block.rowBelow',
  columnRight: 'docs.block.columnRight',
  headerRow: 'docs.block.headerRow',
  deleteRow: 'docs.block.deleteRow',
  deleteColumn: 'docs.block.deleteColumn',
  deleteTable: 'docs.block.deleteTable',
};

/** A block's name in the language in use, or `fallback` for a block this list doesn't know. */
export const blockLabel = (id: string, fallback: string): string => (BLOCK_LABELS[id] ? t(BLOCK_LABELS[id]) : fallback);
