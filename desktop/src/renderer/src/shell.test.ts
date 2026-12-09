// The window shell: chrome on the window, the views in one concentric inset card.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(import.meta.dirname, path), 'utf8');
const app = read('App.tsx'), styles = read('styles.css'), tabs = read('Tabs.css'), flight = read('InFlight.css'), agent = read('AgentPanel.css');
const px = (css: string, pattern: RegExp) => Number(css.match(pattern)?.[1]);

describe('window shell', () => {
  it('mounts the mission workspace with desktop chrome above the workspace content', () => {
    const commandCenter = read('command-center/CommandCenterApp.tsx');
    const mission = read('command-center/views/MissionControlView.tsx');
    // The chrome moved out of the view into KeplerTopBar; the view renders it first, then the workspace.
    const topbar = mission.indexOf('<KeplerTopBar');
    const workspace = mission.indexOf('<main className="kp-center ag-center"');
    expect(app).toContain('return <CommandCenterApp />');
    expect(commandCenter).toContain('<MissionControlView');
    expect(topbar).toBeGreaterThan(-1);
    expect(workspace).toBeGreaterThan(topbar);
    expect(mission).toContain('aria-label="Active Engineering Workspace"');
  });

  it('insets every card evenly, with corners concentric with the 16pt window corner', () => {
    expect(styles).toContain('.win{--win-r:16px;--inset:8px;--card-r:calc(var(--win-r) - var(--inset));');
    expect(styles).toMatch(/\.panel\{[^}]*margin:0 var\(--inset\) var\(--inset\) 0;[^}]*border-radius:var\(--card-r\)/);
    expect(styles).toContain('.side-hidden .panel{margin-left:var(--inset)}');
    expect(flight).toMatch(/\.flight\{[^}]*margin:0 var\(--inset\) var\(--inset\) 0;[^}]*border-radius:var\(--card-r\)/);
    expect(agent).toMatch(/\.ya-col\{[^}]*margin:0 var\(--inset\) var\(--inset\) 0/);
    expect(agent).toMatch(/\.ya-panel\{[^}]*border-radius:var\(--card-r\)/);
  });

  it('keeps the minimized agent pills on the same corner as the cards (#481)', () => {
    expect(px(agent, /--dock-win-r:(\d+)px/)).toBe(px(styles, /--win-r:(\d+)px/));
    expect(px(agent, /--dock-in:(\d+)px/)).toBe(px(styles, /--inset:(\d+)px/));
    expect(agent).toContain('border-radius:calc(var(--dock-win-r) - var(--dock-in))');
  });

  it('centres the traffic lights on the chrome row, and the tab bar clears them with the sidebar hidden', () => {
    const lights = readFileSync(resolve(import.meta.dirname, '../../main/windows.ts'), 'utf8').match(/const WINDOW_BUTTONS = \{ x: (\d+), y: (\d+) \}/)!;
    const [x, y] = [Number(lights[1]), Number(lights[2])];
    const row = px(tabs, /\.tabs-strip\{height:(\d+)px/);
    expect(row).toBe(px(styles, /\.side-top\{height:(\d+)px/));
    expect(y + 12 / 2).toBe(row / 2);
    const lightsEnd = x + 3 * 12 + 2 * 8, toggleStart = px(tabs, /\.tabs-strip\{[^}]*padding:0 (\d+)px/) + px(tabs, /\.side-hidden \.tabs-lights\{width:(\d+)px\}/);
    expect(toggleStart - lightsEnd).toBeGreaterThanOrEqual(8);
  });

  it('drags the window from the empty chrome and never from its controls', () => {
    expect(tabs).toContain('.mac .tabs-strip{-webkit-app-region:drag}');
    expect(tabs).toContain('.mac .tabs-tab,.mac .tabs-add,.mac .tabs-flight{-webkit-app-region:no-drag}');
    expect(tabs).toMatch(/\.tabs-nav\{[^}]*-webkit-app-region:no-drag/);
    expect(styles).toContain('.mac .side-top,.mac .vh{-webkit-app-region:drag}');
  });
});
