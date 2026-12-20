// Fetching a catalog in the browser (catalogs.browser.ts). On the server every catalog is already there, so nothing is
// fetched. The version is a hash of src/i18n (next.config.ts), so the browser keeps each file until the text changes.
import { CATALOGS } from "#i18n/catalogs";
import type { Catalog } from "./catalogs";
import type { Locale } from "./index";

export const I18N_VERSION = process.env.NEXTUP_I18N_VERSION ?? "dev";

/** Where the browser gets one language's catalog (app/api/i18n/[locale]/route.ts). */
export const catalogUrl = (locale: Locale): string => `/api/i18n/${locale}?v=${I18N_VERSION}`;

export const catalogLoaded = (locale: Locale): boolean => CATALOGS[locale] !== undefined;

/** A promise React's use() reads as done (status "fulfilled") without waiting: what loadCatalogs gives once all are here. */
const settled = (p: Promise<void>): Promise<void> => Object.assign(p, { status: "fulfilled", value: undefined });
const READY = settled(Promise.resolve());

const pending = new Map<string, Promise<void>>();

async function fetchCatalog(locale: Locale): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(catalogUrl(locale));
      if (!res.ok) throw new Error(`catalog ${locale}: HTTP ${res.status}`);
      CATALOGS[locale] = (await res.json()) as Catalog;
      return;
    } catch (err) {
      if (attempt >= 2) throw err;
    }
  }
}

/**
 * The catalogs not here yet, as one promise per set, so React's use() can wait on it across renders. Always a promise,
 * never null: a component that suspended is replayed, and use() must be called again at the same place in the replay.
 */
export function loadCatalogs(locales: readonly Locale[]): Promise<void> {
  const missing = [...new Set(locales)].filter((l) => !catalogLoaded(l)).sort();
  if (missing.length === 0) return READY;
  const key = missing.join(",");
  let p = pending.get(key);
  if (!p) {
    const loading = Promise.all(missing.map(fetchCatalog)).then(() => undefined);
    loading.then(
      () => settled(loading),
      () => pending.delete(key), // a failed load is tried again by the next render
    );
    pending.set(key, (p = loading));
  }
  return p;
}
