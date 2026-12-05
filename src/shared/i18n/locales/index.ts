export type Message = string | { zero?: string; one?: string; two?: string; few?: string; many?: string; other: string };
export type Key = string;
export type Catalog = Record<Key, Message>;
export type SharedCatalog = Catalog;

const emptyCatalog: Catalog = {};

export const catalogs: Record<'en' | 'fr' | 'es' | 'de' | 'ja', Catalog> = {
  en: emptyCatalog,
  fr: emptyCatalog,
  es: emptyCatalog,
  de: emptyCatalog,
  ja: emptyCatalog,
};
