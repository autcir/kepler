// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './_generated/api';
import { readDraft } from './ai';
import schema from './schema';
import { CANVAS_NAME } from '../src/shared/canvasAgent';

const modules = import.meta.glob('./**/*.ts');

afterEach(() => vi.unstubAllEnvs());

describe('task drafts', () => {
  it(`answers null from a document excerpt without an ${CANVAS_NAME} connection, so the app keeps its plain draft`, async () => {
    const t = convexTest(schema, modules);
    expect(await t.action(api.ai.draftFromText, { text: 'Call the printer about proofs', docTitle: 'Launch', today: '2026-10-16' })).toBeNull();
  });

  it('reads the JSON in a reply, marking only Claude-written drafts', () => {
    const text = 'Here you go: {"title": "Confirm proofs with printer.", "notes": " Before Friday ", "due": "2026-10-16"}';
    expect(readDraft({ text, claude: true })).toEqual({ title: 'Confirm proofs with printer', notes: 'Before Friday', due: '2026-10-16', aiDraft: 'claude' });
    expect(readDraft({ text, claude: false })).toEqual({ title: 'Confirm proofs with printer', notes: 'Before Friday', due: '2026-10-16' });
    expect(readDraft({ text: '{"title": "Do it", "due": "Friday"}', claude: true })).toEqual({ title: 'Do it', notes: '', aiDraft: 'claude' });
    const many = JSON.stringify({ title: 'Plan launch', notes: '', subtasks: ['Write brief.', ' ', 'Plan launch', 'Write brief', 3, 'Book shoot', 'Cut teaser', 'Post on Slack', 'Send recap'] });
    expect(readDraft({ text: many, claude: true })?.subtasks).toEqual(['Write brief', 'Book shoot', 'Cut teaser', 'Post on Slack', 'Send recap']);
    expect(readDraft({ text: '{"title": "Reply to Theo", "subtasks": []}', claude: true })).not.toHaveProperty('subtasks');
    expect(readDraft({ text: '{"title": "Reply to Theo", "subtasks": "nope"}', claude: true })).not.toHaveProperty('subtasks');
    for (const reply of [null, { text: null, claude: true }, { text: 'no json', claude: true }, { text: '{"title": ""}', claude: true }, { text: '{bad json}', claude: true }]) expect(readDraft(reply)).toBeNull();
  });
});
