"use client";

import { createContext, use, useContext, useMemo } from "react";
import { formatDate, formatEuro, formatNumber, days, plural, type DateStyle } from "./format";
import { createT, DEFAULT_LOCALE, type Locale, type MessageKey, type T } from "./index";
import { loadCatalogs } from "./load";

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

/**
 * Wait until these languages' texts are in the browser (load.ts), and English with them: it is the fallback, and some
 * texts are read in English on purpose. On the server, and once loaded, this returns at once; before, React keeps the
 * server's HTML and hydrates when they arrive.
 */
export function useCatalogs(locales: readonly Locale[]): void {
  use(loadCatalogs([...locales, DEFAULT_LOCALE])); // a done promise once they are here: use() returns at once
}

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  useCatalogs([locale]);
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export const useLocale = (): Locale => useContext(LocaleContext);

export function useT(): T {
  const locale = useLocale();
  useCatalogs([locale]); // a no-op under I18nProvider; global-error renders without one
  return useMemo(() => createT(locale), [locale]);
}

/** The functions of format.ts, bound to the locale. */
export function useFormat() {
  const locale = useLocale();
  useCatalogs([locale]);
  return useMemo(
    () => ({
      date: (date: Date | string, style: DateStyle) => formatDate(locale, date, style),
      number: (n: number) => formatNumber(locale, n),
      euro: (n: number) => formatEuro(locale, n),
      days: (n: number) => days(locale, n),
      plural: (n: number, oneKey: MessageKey, otherKey: MessageKey) => plural(locale, n, oneKey, otherKey),
    }),
    [locale],
  );
}
