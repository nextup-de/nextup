"use client";
// The first line of a sign-in card: the state badge and, where the card has one, the on/off switch.
import { useT } from "@/i18n/client";
import { STATE_LABEL, type SignInState } from "./signInLabels";
import type { SignInCard } from "./useSignInSettings";
import s from "./settings.module.css";
import styles from "./SignInSettings.module.css";

type Toggle = { card: SignInCard; on: boolean; change: (on: boolean) => void; disabled: boolean; pending: boolean };

export function SignInStatus({ state, toggle }: { state: SignInState; toggle?: Toggle | null }) {
  const t = useT();
  return (
    <div className={styles.statusRow}>
      <span className={styles.badge} data-state={state} data-testid="signin-badge">{t(STATE_LABEL[state])}</span>
      {toggle ? (
        <label className={s.switch}>
          <input type="checkbox" checked={toggle.on} disabled={toggle.pending || toggle.disabled} data-testid={`signin-switch-${toggle.card}`} onChange={(e) => toggle.change(e.currentTarget.checked)} />
          {toggle.on ? t("settingsSignIn.on") : t("settingsSignIn.off")}
        </label>
      ) : null}
    </div>
  );
}
