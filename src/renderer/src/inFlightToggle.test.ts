import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const saved = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) } as Storage;
});

import { getUI, setUI, toggleFlight } from './store';

describe('In flight toggle', () => {
  it('opens and closes In flight in turn', () => {
    setUI({ flightOffered: true, flight: false });
    toggleFlight();
    expect(getUI().flight).toBe(true);
    toggleFlight();
    expect(getUI().flight).toBe(false);
  });

  it('does nothing while no connected agent offers In flight', () => {
    setUI({ flightOffered: false, flight: false });
    toggleFlight();
    expect(getUI().flight).toBe(false);
  });
});
