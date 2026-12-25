// The dev panel's Demo data switch. It is temporary: it holds for every page of this company in this tab and is gone
// when the tab closes, so sessionStorage, not the preferences of lib/browser-prefs.ts (a value an older version stored
// there is ignored). Undefined: nobody touched it.
import { browserStore } from "@/lib/browser-store";

const demoKey = (slug: string) => "nextup." + slug + ".demo.v1";

function readSwitch(slug: string): boolean | undefined {
  try { const v = sessionStorage.getItem(demoKey(slug)); return v === null ? undefined : v === "1"; } catch { return undefined; }
}

export const demoSwitch = browserStore<boolean | undefined>(undefined, readSwitch);

export function setDemoSwitch(slug: string, on: boolean) {
  try { sessionStorage.setItem(demoKey(slug), on ? "1" : "0"); } catch { /* private mode: until the reload */ }
  demoSwitch.set(slug, on);
}
/** Log out: the next person starts with it untouched. */
export function clearDemoSwitch(slug: string) {
  try { sessionStorage.removeItem(demoKey(slug)); } catch { /* private mode */ }
  demoSwitch.set(slug, undefined);
}
