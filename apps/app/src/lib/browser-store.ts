// One value per company, kept in this browser and exposed as an external store for useSyncExternalStore.
// Keyed per company, so two tenants never share one. Nothing leaves the machine.

// The product was NextHub until 21 Sep 2026: a browser that still holds "nexthub.*" keys gets
// them moved over once so nobody loses what was kept on the rename.
function migrate(key: string) {
  const old = key.replace(/^nextup\./, "nexthub.");
  try {
    const v = localStorage.getItem(old);
    if (v !== null && localStorage.getItem(key) === null) localStorage.setItem(key, v);
    if (v !== null) localStorage.removeItem(old);
  } catch { /* ignore */ }
}

export function readKept<T>(key: string): T | null {
  migrate(key);
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
}
export function writeKept(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ }
}
export function removeKept(key: string) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

/** `load` reads a company's value once per page load; from then on it is served from memory (stable reference). */
export function browserStore<T>(empty: T, load: (slug: string) => T) {
  const cache = new Map<string, T>();
  const listeners = new Set<() => void>();
  return {
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    get: (slug: string): T => {
      if (!cache.has(slug)) cache.set(slug, load(slug));
      return cache.get(slug) as T;
    },
    getServer: () => empty,
    set: (slug: string, value: T) => {
      cache.set(slug, value);
      listeners.forEach((fn) => fn());
    },
  };
}
