import { describe, expect, it } from 'vitest';
import { NO_ACCOUNTS, upsertAccount } from './accounts';
import { accountFolder, accountPlace, ACCOUNT_FILE_KEYS, ACCOUNT_PREF_KEYS, ACCOUNT_STORES, deleteSecretItem, DEVICE_FILE_KEYS, DEVICE_PREF_KEYS, holdsAccessKey, parseLegacyConnection, parseSecret, readPrefs, readSecretItem, savePrefs, saveSecretItem, secretKey, startAccounts, type SecretStore } from './phoneAccounts';
import { CANVAS_NAME } from './canvasAgent';

const ids = () => {
  let n = 0;
  return () => `a${++n}`;
};
const none = { accounts: undefined, legacy: undefined, migrated: undefined };
const conn = { convexUrl: 'https://calm-heron-877.convex.cloud/' };

describe('phoneAccounts', () => {
  it('names one Keychain item per account and reads only a usable one', () => {
    expect(secretKey('a1')).toBe('yoji.account.a1');
    expect(parseSecret(JSON.stringify({ convexUrl: 'https://x.convex.cloud', refreshToken: 'r' }))).toEqual({ convexUrl: 'https://x.convex.cloud', refreshToken: 'r' });
    expect(parseSecret(JSON.stringify({ convexUrl: 'https://x.convex.cloud', refreshToken: '' }))).toEqual({ convexUrl: 'https://x.convex.cloud' });
    expect(parseSecret(JSON.stringify({ refreshToken: 'r' }))).toBeNull();
    expect(parseSecret('{')).toBeNull();
    expect(parseSecret(null)).toBeNull();
  });

  it('turns the saved connection into the first account in its old folders, waiting for a sign-in', () => {
    const s = startAccounts(none, conn, { name: 'Mara Quinn', title: 'Studio Lumen' }, 5, ids());
    expect(s.accounts).toEqual({ active: 'a1', list: [{ id: 'a1', url: 'https://calm-heron-877.convex.cloud', email: null, name: 'Mara Quinn', title: 'Studio Lumen', lastUsedAt: 5 }] });
    expect(s.legacy).toBe('a1');
    expect(s.migrated).toBe(true);
    expect(s).not.toHaveProperty('secret');
    expect(accountFolder('a1', s.legacy)).toEqual([]);
    expect(accountFolder('a2', s.legacy)).toEqual(['accounts', 'a2']);
  });

  it('starts empty on a new phone, and never makes the old connection again once it looked', () => {
    expect(startAccounts(none, null, null, 5, ids())).toEqual({ accounts: NO_ACCOUNTS, legacy: null, migrated: true });
    expect(startAccounts({ accounts: { active: null, list: [] }, legacy: 'a1', migrated: true }, conn, null, 5, ids())).toEqual({ accounts: NO_ACCOUNTS, legacy: null, migrated: true });
  });

  it('reads a saved list as it is, keeping the first account only while it is listed', () => {
    const saved = { active: 'a2', list: [{ id: 'a1', url: 'https://calm-heron-877.convex.cloud' }, { id: 'a2', url: 'https://bright-otter-214.convex.cloud' }] };
    const s = startAccounts({ accounts: saved, legacy: 'a1', migrated: true }, conn, null, 5, ids());
    expect(s.accounts.active).toBe('a2');
    expect(s.legacy).toBe('a1');
    expect(startAccounts({ accounts: saved, legacy: 'gone', migrated: true }, null, null, 5, ids()).legacy).toBeNull();
  });

  it('keeps list and display choices with the account and the week start and pause with the phone', () => {
    expect([...ACCOUNT_PREF_KEYS, ...DEVICE_PREF_KEYS]).toHaveLength(new Set([...ACCOUNT_PREF_KEYS, ...DEVICE_PREF_KEYS]).size);
    const device = { weekStart: 'sunday', pausedUntil: 9, layout: 'board', filters: { project: ['p-work'] } };
    const account = { layout: 'list', group: 'project', weekStart: 'monday' };
    expect(readPrefs(device, account)).toEqual({ weekStart: 'sunday', pausedUntil: 9, layout: 'list', group: 'project' });
    expect(readPrefs(device, device)).toEqual(device);
    expect(readPrefs(null, 'junk')).toEqual({});
  });

  it('saves each half into its own file, leaving the other half of a shared file alone', () => {
    const state = { layout: 'board', group: 'when', weekStart: 'sunday', pausedUntil: 0, picked: ['t1'] };
    const first = { layout: 'list', weekStart: 'monday', collapsed: { done: true } };
    const afterDevice = savePrefs(first, state, DEVICE_PREF_KEYS);
    expect(afterDevice).toEqual({ layout: 'list', weekStart: 'sunday', pausedUntil: 0, collapsed: { done: true } });
    expect(savePrefs(afterDevice, state, ACCOUNT_PREF_KEYS)).toEqual({ layout: 'board', group: 'when', weekStart: 'sunday', pausedUntil: 0, collapsed: { done: true } });
    expect(savePrefs(undefined, state, ACCOUNT_PREF_KEYS)).toEqual({ layout: 'board', group: 'when' });
  });
});

/** Account 1 came from yoji.connection.v2 (legacy); account 2 signed in on this phone later. */
const first = 'a1', second = 'a2';
const where = (store: Parameters<typeof accountPlace>[0]) => ({
  first: accountPlace(store, first, first),
  second: accountPlace(store, second, first),
  none: accountPlace(store, null, null),
});

describe('each account keeps its own stores', () => {
  it('keeps chat drafts, their attachment copies and their sync bases per account, the first in Documents/chat-drafts', () => {
    expect(where('chatDrafts')).toEqual({
      first: { base: 'document', path: ['chat-drafts'] },
      second: { base: 'document', path: ['accounts', 'a2', 'chat-drafts'] },
      none: { base: 'document', path: ['chat-drafts'] },
    });
  });

  it('keeps note drafts per account, the first in Documents/note-drafts', () => {
    expect(where('noteDrafts')).toEqual({
      first: { base: 'document', path: ['note-drafts'] },
      second: { base: 'document', path: ['accounts', 'a2', 'note-drafts'] },
      none: { base: 'document', path: ['note-drafts'] },
    });
  });

  it('keeps document drafts per account, the first in Documents/document-drafts', () => {
    expect(where('documentDrafts')).toEqual({
      first: { base: 'document', path: ['document-drafts'] },
      second: { base: 'document', path: ['accounts', 'a2', 'document-drafts'] },
      none: { base: 'document', path: ['document-drafts'] },
    });
  });

  it(`keeps the outbox of unsent Captain, ${CANVAS_NAME} and Agent sends per account, the first in Documents/outbox`, () => {
    expect(where('outbox')).toEqual({
      first: { base: 'document', path: ['outbox'] },
      second: { base: 'document', path: ['accounts', 'a2', 'outbox'] },
      none: { base: 'document', path: ['outbox'] },
    });
  });

  it('keeps Captain views per account, the first in Caches/captain-views and the rest in their own folder', () => {
    expect(where('captainViews')).toEqual({
      first: { base: 'cache', path: ['captain-views'] },
      second: { base: 'document', path: ['accounts', 'a2', 'captain-views'] },
      none: { base: 'cache', path: ['captain-views'] },
    });
  });

  it('keeps the account half of the preferences per account, the first in Documents/yoji-prefs.json', () => {
    expect(where('prefs')).toEqual({
      first: { base: 'document', path: ['yoji-prefs.json'] },
      second: { base: 'document', path: ['accounts', 'a2', 'yoji-prefs.json'] },
      none: { base: 'document', path: ['yoji-prefs.json'] },
    });
  });

  it('puts only the theme, the account list and the week start, time format, pause and notification switch in the phone file', () => {
    expect([...DEVICE_FILE_KEYS].sort()).toEqual(['accounts', 'accounts.legacy', 'accounts.migrated', 'theme', 'yoji.prefs']);
    expect([...DEVICE_PREF_KEYS].sort()).toEqual(['pausedUntil', 'pushOff', 'timeFormat', 'weekStart']);
    expect([...ACCOUNT_FILE_KEYS].sort()).toEqual(['yoji.calendarChip', 'yoji.docs-view', 'yoji.prefs', 'yoji.profile']);
    expect(ACCOUNT_PREF_KEYS).toContain('clearChats');
    expect(ACCOUNT_PREF_KEYS).toContain('filters');
  });

  it('gives every store of a later account a path inside that account folder, and no two accounts the same path', () => {
    const paths = (id: string) => ACCOUNT_STORES.map((s) => accountPlace(s, id, first)).map((p) => `${p.base}:${p.path.join('/')}`);
    for (const p of paths('a2')) expect(p.startsWith('document:accounts/a2/')).toBe(true);
    const all = [...paths(first), ...paths('a2'), ...paths('a3')];
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('upgrading from builds that kept the access key', () => {
  const url = 'https://calm-heron-877.convex.cloud';
  /** What the upgrade writes back to an item that held the key: the item without it, or nothing to delete it. */
  const upgrade = (item: object | string) => {
    const raw = typeof item === 'string' ? item : JSON.stringify(item);
    return holdsAccessKey(raw) ? { rewrite: parseSecret(raw) } : 'untouched';
  };

  it('keeps the deployment of an account that only had the key, which then needs a sign-in', () => {
    const after = upgrade({ convexUrl: url, accessKey: 'k-1' });
    expect(after).toEqual({ rewrite: { convexUrl: url } });
    expect(JSON.stringify(after)).not.toContain('k-1');
  });

  it('keeps the sign-in of an account that had the key and a refresh token, and drops the key', () => {
    expect(upgrade({ convexUrl: url, accessKey: 'k-1', refreshToken: 'r-1' })).toEqual({ rewrite: { convexUrl: url, refreshToken: 'r-1' } });
    expect(upgrade({ convexUrl: url, accessKey: '', refreshToken: 'r-1' })).toEqual({ rewrite: { convexUrl: url, refreshToken: 'r-1' } });
  });

  it('deletes an item that held the key and nothing usable, and leaves items without a key alone', () => {
    expect(upgrade({ accessKey: 'k-1' })).toEqual({ rewrite: null });
    expect(upgrade({ convexUrl: url, refreshToken: 'r-1' })).toBe('untouched');
    expect(upgrade('{')).toBe('untouched');
    expect(holdsAccessKey(null)).toBe(false);
    expect(holdsAccessKey('null')).toBe(false);
  });

  it('never reads the key back from an item, even one that still has it', () => {
    expect(parseSecret(JSON.stringify({ convexUrl: url, accessKey: 'k-1' }))).toEqual({ convexUrl: url });
    expect(parseSecret(JSON.stringify({ convexUrl: url, accessKey: 'k-1', refreshToken: 'r-1' }))).toEqual({ convexUrl: url, refreshToken: 'r-1' });
  });

  it('turns a yoji.connection.v2 that held a key into an account that needs a sign-in, keeping its id and folder when it signs in', () => {
    const v2 = parseLegacyConnection(JSON.stringify({ convexUrl: `${url}/`, accessKey: 'k-1' }));
    expect(v2).toEqual({ convexUrl: `${url}/` });
    expect(parseLegacyConnection(JSON.stringify({ accessKey: 'k-1' }))).toBeNull();
    expect(parseLegacyConnection('{')).toBeNull();
    const s = startAccounts(none, v2, null, 5, ids());
    expect(s.accounts.list).toEqual([{ id: 'a1', url, email: null, name: '', title: '', lastUsedAt: 5 }]);
    expect(JSON.stringify(s)).not.toContain('k-1');
    const again = upsertAccount(s.accounts, { url, email: 'mara@example.com', name: '', title: '' }, 6, ids());
    expect(again.id).toBe(s.legacy);
    expect(accountPlace('chatDrafts', again.id, s.legacy)).toEqual(accountPlace('chatDrafts', s.legacy, s.legacy));
  });
});


describe('where an account Keychain item is saved', () => {
  const AFTER_FIRST_UNLOCK = 0, THIS_DEVICE_ONLY = 1, WHEN_UNLOCKED = 5;
  const secret = JSON.stringify({ convexUrl: 'https://calm-heron-877.convex.cloud', refreshToken: 'r-1' });

  /**
   * The Keychain as expo-secure-store's iOS module uses it: items are found by service and key whatever their
   * accessibility, saving over an item changes only its value, and a locked phone refuses every read and write.
   */
  const keychain = () => {
    const items = new Map<string, { value: string; accessible: number }>();
    const at = (key: string, o?: { keychainService?: string }) => `${o?.keychainService ?? 'app'}/${key}`;
    const store: SecretStore & { items: typeof items; locked: boolean; refuseWrites: boolean } = {
      items,
      locked: false,
      refuseWrites: false,
      AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: THIS_DEVICE_ONLY,
      getItem(key, o) {
        if (store.locked) throw new Error('errSecInteractionNotAllowed');
        return items.get(at(key, o))?.value ?? null;
      },
      setItem(key, value, o) {
        if (store.locked || store.refuseWrites) throw new Error('errSecInteractionNotAllowed');
        const had = items.get(at(key, o));
        items.set(at(key, o), { value, accessible: had ? had.accessible : (o?.keychainAccessible ?? WHEN_UNLOCKED) });
      },
      async deleteItemAsync(key, o) {
        items.delete(at(key, o));
      },
    };
    return store;
  };
  const savedByEarlierBuild = () => {
    const store = keychain();
    store.items.set('app/yoji.account.a1', { value: secret, accessible: AFTER_FIRST_UNLOCK });
    return store;
  };

  it('saves a new sign-in to this phone only', async () => {
    const store = keychain();
    saveSecretItem(store, 'a1', secret);
    await Promise.resolve();
    expect([...store.items]).toEqual([['yoji.accounts/yoji.account.a1', { value: secret, accessible: THIS_DEVICE_ONLY }]]);
    expect(readSecretItem(store, 'a1')).toBe(secret);
  });

  it('moves a sign-in an earlier build saved to this phone only, keeping it signed in', async () => {
    const store = savedByEarlierBuild();
    expect(readSecretItem(store, 'a1')).toBe(secret);
    await Promise.resolve();
    expect([...store.items]).toEqual([['yoji.accounts/yoji.account.a1', { value: secret, accessible: THIS_DEVICE_ONLY }]]);
    expect(readSecretItem(store, 'a1')).toBe(secret);
  });

  it('replaces the copy an earlier build saved when the same account signs in again', async () => {
    const store = savedByEarlierBuild();
    saveSecretItem(store, 'a1', JSON.stringify({ convexUrl: 'https://calm-heron-877.convex.cloud', refreshToken: 'r-2' }));
    await Promise.resolve();
    expect([...store.items.keys()]).toEqual(['yoji.accounts/yoji.account.a1']);
    expect(store.items.get('yoji.accounts/yoji.account.a1')?.accessible).toBe(THIS_DEVICE_ONLY);
  });

  it('keeps an earlier build\'s copy, still signed in, when the Keychain refuses the move', async () => {
    const store = savedByEarlierBuild();
    store.refuseWrites = true;
    expect(readSecretItem(store, 'a1')).toBe(secret);
    await Promise.resolve();
    expect([...store.items.keys()]).toEqual(['app/yoji.account.a1']);
    store.refuseWrites = false;
    expect(readSecretItem(store, 'a1')).toBe(secret);
    await Promise.resolve();
    expect([...store.items.keys()]).toEqual(['yoji.accounts/yoji.account.a1']);
  });

  it('throws while the Keychain is locked instead of answering signed out, and moves nothing', () => {
    for (const store of [keychain(), savedByEarlierBuild()]) {
      const before = [...store.items];
      store.locked = true;
      expect(() => readSecretItem(store, 'a1')).toThrow();
      expect([...store.items]).toEqual(before);
    }
    expect(readSecretItem(keychain(), 'a1')).toBeNull();
  });

  it('forgets an account wherever its item was saved', async () => {
    const store = savedByEarlierBuild();
    store.items.set('yoji.accounts/yoji.account.a1', { value: secret, accessible: THIS_DEVICE_ONLY });
    store.items.set('yoji.accounts/yoji.account.a2', { value: secret, accessible: THIS_DEVICE_ONLY });
    deleteSecretItem(store, 'a1');
    await Promise.resolve();
    expect([...store.items.keys()]).toEqual(['yoji.accounts/yoji.account.a2']);
  });
});
