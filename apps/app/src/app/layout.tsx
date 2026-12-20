import type { Metadata } from "next";
import localFont from "next/font/local";
import { preload } from "react-dom";
import { SITE } from "@/config/site";
import { DEFAULT_LOCALE } from "@/i18n";
import { I18nProvider } from "@/i18n/client";
import { catalogUrl } from "@/i18n/load";
import { getLocale } from "@/i18n/server";
import "./globals.css";

// Fonts are committed in ./fonts (latin subset, SIL Open Font License) and served from this origin.
// No request ever goes to Google - not from a visitor's browser (GDPR, LG München I, 3 O 17493/20) and not from
// the build either: next/font/google downloads at build time, and a failed download broke CI and image builds.
const sans = localFont({ src: "./fonts/manrope-var.woff2", weight: "400 800", variable: "--font-sans", display: "swap" });
const mono = localFont({
  src: [
    { path: "./fonts/plex-mono-400.woff2", weight: "400" },
    { path: "./fonts/plex-mono-500.woff2", weight: "500" },
    { path: "./fonts/plex-mono-600.woff2", weight: "600" },
  ],
  variable: "--font-mono", display: "swap",
});
const inter = localFont({ src: "./fonts/inter-var.woff2", weight: "400 700", variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: `${SITE.name} - ${SITE.tagline}`, template: `%s · ${SITE.name}` },
  description: SITE.description,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  // The browser fetches its texts before it hydrates (src/i18n/load.ts): start that with the HTML, not after the JS.
  for (const l of new Set([locale, DEFAULT_LOCALE])) preload(catalogUrl(l), { as: "fetch", crossOrigin: "anonymous" });
  return (
    <html lang={locale} className={`${sans.variable} ${mono.variable} ${inter.variable}`}>
      <body><I18nProvider locale={locale}>{children}</I18nProvider></body>
    </html>
  );
}
