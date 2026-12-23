// What one poll of an open tab does (useAccessAndRefresh.ts), without React, so a test can drive it.

/** How often a visible tab asks whether anything changed. */
export const POLL_MS = 8000;
/** How often it loads the page anew whatever the answer: roles, settings and what only time changes are not in the mark. */
export const FULL_REFRESH_MS = 60_000;

type Poll = {
  /** Ask for the mark now: its text, "gone" when the session no longer counts here, null when there was no answer. */
  ask: () => Promise<string | "gone" | null>;
  /** The mark the page on screen came with; undefined when the server could not say. */
  shown: () => string | undefined;
  refresh: () => void;
  now: () => number;
};

/** One tick after another: refreshes when the mark is another one than the page's, or the last refresh is too long ago. */
export function changePoll({ ask, shown, refresh, now }: Poll): () => Promise<void> {
  let last = now(), asking = false;
  const go = () => { last = now(); refresh(); };
  return async () => {
    if (shown() === undefined || now() - last >= FULL_REFRESH_MS) return go();
    if (asking) return;
    asking = true;
    const mark = await ask();
    asking = false;
    // No answer (offline, a restart) is no news: the next tick asks again. A lost session is: the refresh leads to the login.
    if (mark !== null && mark !== shown()) go();
  };
}

/** The mark from the server (app/api/[company]/changes). */
export async function askForMark(slug: string): Promise<string | "gone" | null> {
  try {
    const r = await fetch(`/api/${encodeURIComponent(slug)}/changes`, { cache: "no-store" });
    if (r.ok) return await r.text();
    return r.status === 401 || r.status === 404 ? "gone" : null;
  } catch {
    return null;
  }
}
