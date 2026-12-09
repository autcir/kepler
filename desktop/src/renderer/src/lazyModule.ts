// A module loaded with import() once it's first needed, so its code stays out of the first-load chunk. Components
// using it render a placeholder until it's there, without Suspense: a Suspense boundary that hides and shows its
// content re-runs effects, and Tiptap's editors read their view in effects before it's mounted again.
import { useEffect, useState } from 'react';

export interface LazyModule<T> {
  /** The module once loaded, else null; loads it on first use and re-renders when it lands. */
  use: () => T | null;
  /** Starts loading it, as App does once the first screen is up. */
  preload: () => Promise<T>;
}

export function lazyModule<T>(load: () => Promise<T>): LazyModule<T> {
  let loaded: T | null = null, pending: Promise<T> | null = null;
  const preload = () => (pending ??= load().then((m) => (loaded = m)));
  return {
    preload,
    use: () => {
      const [m, setM] = useState(loaded);
      useEffect(() => {
        if (!m) void preload().then(setM);
      }, [m]);
      return m;
    },
  };
}
