import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { autostartCommand, autostartEntry, setAutostart } from './autostart';

describe('launch at login on Linux', () => {
  it('starts the AppImage itself when yoji runs from one, else the binary', () => {
    expect(autostartCommand({ APPIMAGE: '/home/ana/Apps/yoji.AppImage' }, '/tmp/.mount_yojiAb/yoji')).toBe('/home/ana/Apps/yoji.AppImage');
    expect(autostartCommand({}, '/opt/yoji/yoji')).toBe('/opt/yoji/yoji');
  });

  it('writes an XDG autostart entry, quoting a path with spaces', () => {
    expect(autostartEntry('/opt/yoji/yoji')).toContain('\nExec=/opt/yoji/yoji\n');
    expect(autostartEntry('/home/ana/My Apps/yoji 100%.AppImage')).toContain('\nExec="/home/ana/My Apps/yoji 100%%.AppImage"\n');
    expect(autostartEntry('/opt/yoji/yoji')).toMatch(/^\[Desktop Entry\]\nType=Application\nName=KEPLER\n/);
  });

  it('turns on and off by adding and removing ~/.config/autostart/kepler.desktop', () => {
    const home = mkdtempSync(join(tmpdir(), 'yoji-autostart-')), env = { XDG_CONFIG_HOME: home };
    const file = join(home, 'autostart', 'kepler.desktop');
    setAutostart(true, env, '/opt/yoji/yoji');
    expect(readFileSync(file, 'utf8')).toContain('Exec=/opt/yoji/yoji');
    setAutostart(false, env, '/opt/yoji/yoji');
    expect(existsSync(file)).toBe(false);
    setAutostart(false, env, '/opt/yoji/yoji');
  });
});
