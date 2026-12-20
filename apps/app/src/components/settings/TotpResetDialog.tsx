"use client";
// Asks before a manager's second factor is reset.
import { useT } from "@/i18n/client";
import type { MemberRow } from "@/server/actions/members";
import type { MembersState } from "./useMembersView";
import s from "./settings.module.css";

export function TotpResetDialog({ v, askingTotp }: { v: MembersState; askingTotp: MemberRow }) {
  const t = useT();
  const { setAskingTotp, resetting, resetTotp } = v;
  return (
    <div className={s.scrim} onClick={() => setAskingTotp(null)}>
      <div className={s.dialog} role="alertdialog" aria-modal="true" aria-labelledby="totp-title" onClick={(e) => e.stopPropagation()}>
        <p id="totp-title" className={s.dialogText}>{t("settings.totpResetAsk", { name: askingTotp.name })}</p>
        <div className={s.dialogButtons}>
          <button type="button" className={s.soft} onClick={() => setAskingTotp(null)}>{t("settings.cancel")}</button>
          <button type="button" className={s.dangerBtn} disabled={resetting} onClick={() => resetTotp(askingTotp)}>{t("settings.totpResetConfirm")}</button>
        </div>
      </div>
    </div>
  );
}
