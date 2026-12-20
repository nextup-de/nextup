// One language's catalog for the browser (src/i18n/load.ts): the JS chunks carry no text, the page fetches the
// language it shows. A request with the current version may be kept for a year; the text changes only with a deploy.
import { CATALOGS } from "#i18n/catalogs";
import { isLocale } from "@/i18n";
import { I18N_VERSION } from "@/i18n/load";

const bodies = new Map<string, string>();

export async function GET(req: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const catalog = isLocale(locale) ? CATALOGS[locale] : undefined;
  if (!catalog) return new Response("Not found", { status: 404 });
  let body = bodies.get(locale);
  if (body === undefined) bodies.set(locale, (body = JSON.stringify(catalog)));
  const current = new URL(req.url).searchParams.get("v") === I18N_VERSION && I18N_VERSION !== "dev";
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": current ? "public, max-age=31536000, immutable" : "no-cache",
    },
  });
}
