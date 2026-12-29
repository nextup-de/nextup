// What one poll of an open tab does (useAccessAndRefresh.ts), without React, so a test can drive it.
import type { PageHeld } from "@/features/cases/shell-news";

/** How often a visible tab asks whether anything changed for this person: the mark (lib/db/viewer-changes.ts). */
export const POLL_MS = 8000;
/** How often it asks about the rest too: roles, people, settings, switches and the day are in the page stamp (server/shell-data.ts), not in the mark. */
export const FULL_CHECK_MS = 60_000;

/** `page`: only when it was asked for. */
type Answer = { mark: string; page?: string };
type Poll = {
  /** Ask what the page would come with now, with the page stamp when `all`; "gone" when the session no longer counts here, null when there was no answer. */
  ask: (all: boolean) => Promise<Answer | "gone" | null>;
  /** What the page on screen came with; undefined when the server could not say. */
  shown: () => Omit<PageHeld, "stamp"> | undefined;
  /** Does the page show something neither of the two knows about? Then only a load can say whether it is still so (ownData.ts). */
  readsMore: () => boolean;
  refresh: () => void;
  now: () => number;
};

/** One tick after another: loads the page anew when what it came with is no longer so. */
export function changePoll({ ask, shown, readsMore, refresh, now }: Poll): () => Promise<void> {
  let checked = now(), asking = false;
  const go = () => { checked = now(); refresh(); };
  return async () => {
    const all = now() - checked >= FULL_CHECK_MS;
    if (shown() === undefined || (all && readsMore())) return go();
    if (asking) return;
    asking = true;
    const answer = await ask(all);
    asking = false;
    // No answer (offline, a restart) is no news: the next tick asks again. A lost session is: the refresh leads to the login.
    if (answer === null) return;
    const has = shown();
    if (answer === "gone" || answer.mark !== has?.mark || (all && answer.page !== has.page)) return go();
    if (all) checked = now();
  };
}

/** The mark from the server, and the page stamp after it when `all` (app/api/[company]/changes). */
export async function askForChanges(slug: string, all: boolean): Promise<Answer | "gone" | null> {
  try {
    const r = await fetch(`/api/${encodeURIComponent(slug)}/changes${all ? "?all" : ""}`, { cache: "no-store" });
    if (!r.ok) return r.status === 401 || r.status === 404 ? "gone" : null;
    const [mark, page] = (await r.text()).split(" ");
    return { mark, page };
  } catch {
    return null;
  }
}
