// The React side of ./index: components read their translator from useT(), so a language switch draws them again.
// The translator itself changes with the language, so memoized children that take it update too.
import { useSyncExternalStore } from 'react';
import { lang, locale, onLanguage, translator, type Translate } from './index';

const snapshot = (): string => `${lang()}|${locale()}`;

/** The translator for the language in use. */
export function useT(): Translate {
  const [l, at] = useSyncExternalStore(onLanguage, snapshot, snapshot).split('|') as [ReturnType<typeof lang>, string];
  return translator(l, at);
}
