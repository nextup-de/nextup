// The browser gets no catalog in its JS: it fetches the one it shows from /api/i18n/<locale> (src/i18n/load.ts).
import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/i18n/[locale]/route";
import { CATALOGS as BROWSER } from "@/i18n/catalogs.browser";
import { CATALOGS } from "#i18n/catalogs";
import { de } from "@/i18n/de";
import { en } from "@/i18n/en";
import { catalogUrl, I18N_VERSION, loadCatalogs } from "@/i18n/load";

const call = (locale: string, v: string | null = I18N_VERSION) =>
  GET(new Request(`http://x/api/i18n/${locale}${v === null ? "" : `?v=${v}`}`), { params: Promise.resolve({ locale }) });

describe("catalogs", () => {
  it("the server and the tests read both languages; the browser build starts with none", () => {
    expect(CATALOGS).toEqual({ de, en });
    expect(BROWSER).toEqual({});
  });

  it("with every catalog here, loading answers a promise React's use() reads as done, so nothing waits", () => {
    expect(loadCatalogs(["de", "en"])).toMatchObject({ status: "fulfilled" });
  });

  it("German has every English key, so a German page never needs the English fallback it no longer brings along", () => {
    for (const [ns, keys] of Object.entries(en)) expect(Object.keys(de[ns as keyof typeof de]).sort()).toEqual(Object.keys(keys).sort());
  });
});

describe("GET /api/i18n/<locale>", () => {
  it("answers each language's catalog as the server has it", async () => {
    for (const locale of ["de", "en"] as const) {
      const res = await call(locale);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual(CATALOGS[locale]);
    }
  });

  it("refuses a language it does not know", async () => {
    expect((await call("fr")).status).toBe(404);
    expect((await call("__proto__")).status).toBe(404);
  });

  it("lets the browser keep only a request for the current version, and never the development one", async () => {
    expect((await call("de", "old")).headers.get("Cache-Control")).toBe("no-cache");
    expect((await call("de", null)).headers.get("Cache-Control")).toBe("no-cache");
    // Under vitest there is no build: the version is "dev", which is never kept.
    expect(I18N_VERSION).toBe("dev");
    expect((await call("de")).headers.get("Cache-Control")).toBe("no-cache");
    expect(catalogUrl("de")).toBe("/api/i18n/de?v=dev");
  });
});
