// The catalogs in the browser: empty until load.ts fills them from /api/i18n/<locale>, which I18nProvider and useT
// wait for before they render (client.tsx). The server's copy is catalogs.ts.
import type { Catalog } from "./catalogs";

export const CATALOGS: Partial<Record<"de" | "en", Catalog>> = {};
