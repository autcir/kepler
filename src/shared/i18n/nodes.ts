// Messages with a slot drawn as a React node, such as a bold title inside a toast. The whole sentence stays one
// message, so each language keeps its own word order around the node.
import { createElement, Fragment, type ReactNode } from 'react';
import type { Key, Translate, Vars } from './index';

const MARK = '\u0000';

/** The message for `key` with its {`slot`} replaced by `node`. */
export function tNode(t: Translate, key: Key, slot: string, node: ReactNode, vars?: Vars): ReactNode {
  const [before, ...after] = t(key, { ...vars, [slot]: MARK }).split(MARK);
  return createElement(Fragment, null, before, node, after.join(''));
}
