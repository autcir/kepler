import { useCallback, useEffect, useRef, useState } from 'react';
import type { Permission, PermissionLevel } from '../../../shared/permission';
import { api } from './apiClient';

export interface PermissionChoice {
  /** What the server said last. `null` while it has not answered, and nothing is claimed then. */
  permission: Permission | null;
  /** The level that holds here, or the one chosen before the first message. */
  level: PermissionLevel | null;
  choose: (level: PermissionLevel, confirmed?: boolean) => Promise<void>;
  /** Gives a new conversation the level chosen before it existed. */
  settle: (conversationId: string) => Promise<void>;
}

/** The level of one conversation. `null` is a conversation not begun yet. */
export function usePermission(conversationId: string | null, onToast: (message: string) => void): PermissionChoice {
  const [permission, setPermission] = useState<Permission | null>(null);
  const [chosen, setChosen] = useState<PermissionLevel | null>(null);
  const here = useRef(conversationId);
  here.current = conversationId;

  const read = useCallback(() => {
    api.permission(conversationId).then(
      (next) => here.current === conversationId && setPermission(next),
      () => here.current === conversationId && setPermission(null),
    );
  }, [conversationId]);

  useEffect(() => {
    setPermission(null);
    setChosen(null);
    read();
    // Another window can change it too.
    window.addEventListener('focus', read);
    return () => window.removeEventListener('focus', read);
  }, [read]);

  // The server ends it by its own clock: asked again when that moment comes.
  const until = permission?.freeUntil ?? null;
  useEffect(() => {
    if (!until) return undefined;
    const timer = window.setTimeout(read, Math.max(1_000, Date.parse(until) - Date.now() + 1_000));
    return () => window.clearTimeout(timer);
  }, [until, read]);

  const choose = useCallback(
    async (level: PermissionLevel, confirmed = false) => {
      if (!conversationId) {
        setChosen(level);
        return;
      }
      try {
        const next = await api.choosePermission({ conversationId, level, confirmed });
        if (here.current === conversationId) setPermission(next);
      } catch (cause) {
        onToast(cause instanceof Error ? cause.message : 'The permission level did not change.');
      }
    },
    [conversationId, onToast],
  );

  const settle = useCallback(
    async (id: string) => {
      if (chosen) await api.choosePermission({ conversationId: id, level: chosen, confirmed: false });
    },
    [chosen],
  );

  return { permission, level: chosen ?? permission?.level ?? null, choose, settle };
}
