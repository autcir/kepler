// What an app holds in memory for the account that's open: a deployment's inbox threads, Slack people, document
// copies and the like, kept in module caches that outlive a screen. The phone keeps one account open at a time and
// remounts its screens on a switch, which leaves module caches alone, so each one registers here and is emptied when
// another account opens (the Mac reopens its windows instead, which drops them with the page).

const caches = new Set<{ clear(): void }>();

/** Registers a cache that holds the open account's data, and answers it, so a module can declare one in place. */
export function perAccount<T extends { clear(): void }>(cache: T): T {
  caches.add(cache);
  return cache;
}

/** Empties every registered cache, for the moment another account opens. */
export function forgetAccountCaches(): void {
  for (const cache of caches) {
    try {
      cache.clear();
    } catch {
      /* one cache that can't be emptied never keeps the others */
    }
  }
}
