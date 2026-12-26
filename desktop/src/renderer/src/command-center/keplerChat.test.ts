import { describe, expect, it } from 'vitest';
import { keplerConversation, messageProject } from './keplerChat';

describe('the chat with Kepler over every project', () => {
  it('goes on from the last conversation that has no project', () => {
    const found = keplerConversation([
      { id: 'old', updatedAt: '2026-01-01' },
      { id: 'new', updatedAt: '2026-01-03' },
      { id: 'closed', updatedAt: '2026-01-04', status: 'archived' },
      { id: 'shop', projectId: 'p1', updatedAt: '2026-01-05' },
    ]);
    expect(found?.id).toBe('new');
    expect(keplerConversation([{ id: 'shop', projectId: 'p1' }])).toBeNull();
  });

  it('never guesses a project for a message to Kepler', () => {
    expect(messageProject(true, undefined, 'first-of-the-list')).toBeUndefined();
    expect(messageProject(false, '', undefined, 'p1')).toBe('p1');
  });
});
