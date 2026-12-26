import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Project } from '../../../../shared/commandCenter';
import { ContextBar } from './ContextBar';

const projects = [{ id: 'p1', name: 'Shop' }] as Project[];
const render = (overAll: boolean): string => renderToStaticMarkup(
  <ContextBar projects={projects} activeProjectId="p1" overAll={overAll} onSelectProject={() => undefined} onOpenTarget={() => undefined} />,
);

describe('ContextBar', () => {
  it('names no project over the chat about all of them', () => {
    expect(render(true)).toContain('All projects');
    expect(render(true)).not.toContain('Shop');
    expect(render(false)).toContain('Shop');
  });
});
