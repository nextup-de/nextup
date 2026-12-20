// The catalogs on the server, in tests and scripts: both languages, read from the namespace files. The browser build
// resolves `#i18n/catalogs` to catalogs.browser.ts instead (package.json "imports"), so no catalog is in a JS chunk.
import { de } from "./de";
import { en } from "./en";

export type Catalog = Record<string, Record<string, string>>;

export const CATALOGS: Partial<Record<"de" | "en", Catalog>> = { de, en };
