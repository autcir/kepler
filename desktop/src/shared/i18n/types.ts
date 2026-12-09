/** Plural forms of one message, picked by its {count}: English, French, Spanish and German use one and other (French counts 0 as one), Japanese only other. */
export interface Plural {
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
}

/** A message: text with {name} slots, or its plural forms. */
export type Message = string | Plural;
