"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Banner, Fold } from "@/components/ui/elements";
import { setLocale } from "@/server/actions/locale";
import { useLocale, useT } from "@/i18n/client";
import { LOCALES, type Locale, type MessageKey } from "@/i18n";
import styles from "./ProfileView.module.css";

// Each language is named in its own language, so these are never translated.
const LANGUAGE_KEY: Record<Locale, MessageKey> = { de: "profile.languageGerman", en: "profile.languageEnglish" };

/** The language of the app for this person: a cookie (and the profile when signed in), then a refresh. */
export function LanguageSwitch() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const choose = (next: Locale) => {
    if (next === locale) return;
    setError(null);
    start(async () => {
      const res = await setLocale(next);
      if (res.ok) router.refresh();
      else setError(res.error);
    });
  };
  return <Fold name="language" summary={t("profile.language")} meta={t(LANGUAGE_KEY[locale])} open={error !== null}>
    <div role="radiogroup" aria-label={t("profile.language")} className={styles.languages}>
      {LOCALES.map((l) => <button key={l} type="button" role="radio" lang={l} aria-checked={l === locale} disabled={pending} className={styles.segment} onClick={() => choose(l)}>{t(LANGUAGE_KEY[l])}</button>)}
    </div>
    {error ? <Banner tone="error">{error}</Banner> : null}
  </Fold>;
}
