"use client";
// One "our details" line of a sign-in card: a label, the value and a copy button.
import { useT } from "@/i18n/client";
import s from "./settings.module.css";
import styles from "./SignInSettings.module.css";

const copy = (v: string) => { void navigator.clipboard?.writeText(v).catch(() => undefined); };

export function SignInCopyRow({ label, value: v }: { label: string; value: string }) {
  const t = useT();
  return (
    <div className={s.wellRow}>
      <dt>{label}</dt>
      <dd className={styles.copyLine}><span className={s.mono}>{v}</span> <button className={s.soft} type="button" onClick={() => copy(v)}>{t("settingsSignIn.copy")}</button></dd>
    </div>
  );
}
