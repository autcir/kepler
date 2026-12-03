// The first blocks behind every paper card (documents:heads), shared by the Mac and the phone.
import { useEffect, useState } from 'react';
import type { DocumentHead, HeadBlock } from './documentContent';
import type { DocumentsSource } from './documents';

const known = new Map<string, DocumentHead>(), asking = new Set<string>();
const BATCH = 100;

/**
 * The first blocks of the documents on screen, asked for in batches as they come into view and kept for the session, so
 * scrolling back or returning from a document draws them at once. One saved at a newer revision is asked for again,
 * and shows its older blocks meanwhile.
 */
export function useHeads(source: DocumentsSource, shown: readonly { _id: string; revision: number }[]): (id: string) => HeadBlock[] | undefined {
  const [, redraw] = useState(0);
  const scope = source.scope, wanted = shown.map((d) => `${d._id}@${d.revision}`).join(',');
  useEffect(() => {
    if (!source.heads) return;
    const missing = shown.filter((d) => known.get(`${scope}:${d._id}`)?.revision !== d.revision && !asking.has(`${scope}:${d._id}@${d.revision}`));
    for (let at = 0; at < missing.length; at += BATCH) {
      const batch = missing.slice(at, at + BATCH), keys = batch.map((d) => `${scope}:${d._id}@${d.revision}`);
      for (const key of keys) asking.add(key);
      void source.heads(batch.map((d) => d._id)).then((heads) => {
        for (const head of heads) {
          const was = known.get(`${scope}:${head._id}`);
          if (!was || was.revision <= head.revision) known.set(`${scope}:${head._id}`, head);
        }
        redraw((n) => n + 1);
      }, () => {}).finally(() => { for (const key of keys) asking.delete(key); });
    }
  }, [source, wanted]);
  return (id) => known.get(`${scope}:${id}`)?.head;
}
