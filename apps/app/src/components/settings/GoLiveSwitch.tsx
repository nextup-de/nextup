"use client";
// The go-live page's stage switch, with why it is blocked while needed checks are open.
import { useT } from "@/i18n/client";
import type { GoLiveState } from "./useGoLive";
import s from "./settings.module.css";
import styles from "./GoLive.module.css";

export function GoLiveSwitch({ v }: { v: GoLiveState }) {
  const t = useT();
  const { sw, pending, ask } = v;
  return sw ? (
    <div className={styles.switchBox}>
      <button type="button" className={s.save} disabled={sw.disabled || pending} data-testid="settings-golive-switch" data-to={sw.to}
        aria-describedby={sw.disabled ? "golive-blocked" : undefined}
        onClick={ask}>
        {t(sw.label)}
      </button>
      {sw.disabled ? <p id="golive-blocked" className={styles.hint} data-testid="settings-golive-blocked">{t("settingsGoLive.blockedHint", { count: sw.open, n: sw.open })}</p> : null}
    </div>
  ) : null;
}
