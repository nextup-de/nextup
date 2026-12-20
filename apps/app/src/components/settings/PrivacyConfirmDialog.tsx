"use client";
// Asks before a shortened retention rule is saved, with how many rows the next run removes per rule.
import { useFormat, useT } from "@/i18n/client";
import { CONFIRM_KEY, msg } from "./privacyKeys";
import type { PrivacyState } from "./usePrivacySettings";
import s from "./settings.module.css";
import p from "./PrivacySettings.module.css";

type Confirm = NonNullable<PrivacyState["confirm"]>;

export function PrivacyConfirmDialog({ v, confirm }: { v: PrivacyState; confirm: Confirm }) {
  const t = useT();
  const f = useFormat();
  const { setConfirm, pending, commit } = v;
  return (
    <div className={s.scrim}>
      <div className={s.dialog} role="dialog" aria-modal="true" aria-label={t("settingsPrivacy.confirmTitle")} data-testid="settings-privacy-confirm">
        <h2 className={s.cardTitle}>{t("settingsPrivacy.confirmTitle")}</h2>
        <p className={s.dialogText}>{t("settingsPrivacy.confirmIntro")}</p>
        <ul className={p.list}>
          {confirm.map((c) => <li key={c.kind}>{t(msg(CONFIRM_KEY[c.kind]), { n: f.number(c.n) })}</li>)}
        </ul>
        <p className={s.dialogText}>{t("settingsPrivacy.confirmUndo")}</p>
        <div className={s.dialogButtons}>
          <button type="button" className={s.soft} onClick={() => setConfirm(null)}>{t("settingsPrivacy.confirmNo")}</button>
          <button type="button" className={s.save} disabled={pending} onClick={commit} data-testid="settings-privacy-confirm-yes">{t("settingsPrivacy.confirmYes")}</button>
        </div>
      </div>
    </div>
  );
}
