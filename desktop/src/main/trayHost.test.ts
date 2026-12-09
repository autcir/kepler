import { describe, expect, it } from 'vitest';
import { ownerReply, xembedTray } from './trayHost';

describe('whether a Linux desktop shows tray icons', () => {
  it('reads the session bus’s answer from gdbus or dbus-send', () => {
    expect(ownerReply('(true,)\n')).toBe(true);
    expect(ownerReply('(false,)\n')).toBe(false);
    expect(ownerReply('method return time=1 sender=org.freedesktop.DBus\n   boolean true\n')).toBe(true);
    expect(ownerReply('   boolean false\n')).toBe(false);
    expect(ownerReply(null)).toBeNull();
    expect(ownerReply('')).toBeNull();
  });

  it('without a StatusNotifierWatcher, counts on an old X11 tray only outside GNOME and Wayland', () => {
    expect(xembedTray({ XDG_SESSION_TYPE: 'x11', XDG_CURRENT_DESKTOP: 'XFCE' })).toBe(true);
    expect(xembedTray({ XDG_SESSION_TYPE: 'x11', XDG_CURRENT_DESKTOP: 'ubuntu:GNOME' })).toBe(false);
    expect(xembedTray({ XDG_SESSION_TYPE: 'wayland', XDG_CURRENT_DESKTOP: 'KDE' })).toBe(false);
    expect(xembedTray({ WAYLAND_DISPLAY: 'wayland-0' })).toBe(false);
  });
});
