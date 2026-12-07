export type SetupStep = 'push' | 'secrets' | 'auth' | 'claim';

export type SetupTarget =
  | { kind: 'cloud'; url: string; key: string }
  | { kind: 'self-hosted'; url: string; key: string };

export const SETUP_STEPS: readonly SetupStep[] = ['push', 'secrets', 'auth', 'claim'];
