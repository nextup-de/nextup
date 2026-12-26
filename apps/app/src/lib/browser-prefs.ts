// What this browser remembers about how someone looks at a company: the department in view, the page's look, and
// without a session who they look as. Preferences, not facts, so they never reach the server.
import type { Role } from "@/config/roles";
import { browserStore, readKept, removeKept, writeKept } from "./browser-store";

export type BrowserPrefs = {
  dept?: string;
  /** Without a session only: the role looked at, and the seat whose inbox a team leader opened. */
  role?: Role; leadAs?: string | null;
  /** Animations on (default) or off; the old round corners and the old black accent, both off by default. */
  motion?: boolean; roundCorners?: boolean; blackAccent?: boolean;
  /** This browser's dot grid, unset = the config default (features/design/dots). */
  dotsStrength?: number; dotSpacing?: number;
};

const prefsKey = (slug: string) => "nextup." + slug + ".prefs.v1";

export const browserPrefs = browserStore<BrowserPrefs>({}, (slug) => ({ ...readKept<BrowserPrefs>(prefsKey(slug)) }));

export function setPrefs(slug: string, patch: BrowserPrefs) {
  const prefs = { ...browserPrefs.get(slug), ...patch };
  writeKept(prefsKey(slug), prefs);
  browserPrefs.set(slug, prefs);
}
/** Log out: forget who was looking (role, desk, scope). The event log stays - it is the company's, not the user's. */
export function clearPrefs(slug: string) {
  removeKept(prefsKey(slug));
  browserPrefs.set(slug, {});
}
