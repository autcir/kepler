import { useEffect, useState, useSyncExternalStore } from 'react';
import { useConfig } from './config';
import { connectDocuments, type DocumentSnapshot, type DocumentsSource } from '../../shared/documents';

export { connectDocuments, documentError, type DocumentSnapshot, type DocumentsSource } from '../../shared/documents';
export type { DocumentRecord, DocumentSummary } from '../../shared/documentContent';

const empty: DocumentSnapshot = { documents: [], folders: [], ready: false, error: null };
let shared: { url: string; source: DocumentsSource; users: number } | null = null;
const noSubscribe = () => () => {};

export function useDocuments(): DocumentSnapshot & { source: DocumentsSource | null } {
  const config = useConfig();
  const url = config?.convexUrl;
  const [source, setSource] = useState<DocumentsSource | null>(null);
  useEffect(() => {
    if (!url) { setSource(null); return; }
    if (!shared || shared.url !== url) {
      shared = { url, source: connectDocuments(url), users: 0 };
      const source = shared.source;
      void import('./documentUploads').then((m) => m.resumeUploads(source));
    }
    const connection = shared;
    connection.users++;
    setSource(connection.source);
    return () => {
      connection.users--;
      queueMicrotask(() => {
        if (connection.users) return;
        connection.source.close?.();
        if (shared === connection) shared = null;
      });
    };
  }, [url]);
  const snapshot = useSyncExternalStore(source?.subscribe ?? noSubscribe, source?.snapshot ?? (() => empty));
  return { ...snapshot, source };
}
