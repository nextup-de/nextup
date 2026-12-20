"use client";
// The result of the last sign-in or export test: none yet, ok (with the matched person for SSO), or failed with why.
import { useT } from "@/i18n/client";
import { SSO_CODE, stamp } from "./signInLabels";
import type { TestView } from "./SignInSettings";
import s from "./settings.module.css";
import styles from "./SignInSettings.module.css";

export function SignInTestLine({ test: v, sso, company }: { test: TestView | null; sso: boolean; company: string }) {
  const t = useT();
  if (!v) return <span className={s.mute}>{t("settingsSignIn.testNone")}</span>;
  if (v.ok) return <span className={styles.ok}>{sso && v.name ? t("settingsSignIn.testOkMatched", { name: v.name }) : t("settingsSignIn.testOk", { at: stamp(v.at) })}</span>;
  const key = SSO_CODE[v.detail];
  const text = key ? t(key, { company }) : v.detail;
  return <span className={styles.fail}>{t("settingsSignIn.testFailed", { at: stamp(v.at), detail: text })}</span>;
}
