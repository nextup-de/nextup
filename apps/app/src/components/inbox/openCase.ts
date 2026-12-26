// The case open in the inbox, for whoever outside the page wants to follow along. In memory, one tab.
let openCase: string | null = null;
const subs = new Set<() => void>();
const set = (id: string | null) => { openCase = id; subs.forEach((f) => f()); };

/** Says which case is open, null for none. Returns the clear function, for an effect. */
export function showOpenCase(id: string | null): () => void {
  set(id);
  return () => { if (openCase === id) set(null); };
}
export const subscribeOpenCase = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getOpenCase = () => openCase;
export const noOpenCase = () => null;
