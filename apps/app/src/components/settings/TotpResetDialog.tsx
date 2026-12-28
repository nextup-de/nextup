"use client";
// Asks before a manager's second factor is reset.
import { useT } from "@/i18n/client";
import type { MemberRow } from "@/server/actions/members";
import type { MembersState } from "./useMembersView";
import s from "./settings.module.css";
import { SettingsDialog } from "./SettingsDialog";

export function TotpResetDialog({ v, askingTotp }: { v: MembersState; askingTotp: MemberRow }) {
  const t = useT();
  const { setAskingTotp, resetting, resetTotp } = v;
  return (
    <SettingsDialog onClose={() => setAskingTotp(null)} role="alertdialog" aria-labelledby="totp-title">
      <p id="totp-title" className={s.dialogText}>{t("settings.totpResetAsk", { name: askingTotp.name })}</p>
      <div className={s.dialogButtons}>
        <button type="button" className={s.soft} onClick={() => setAskingTotp(null)}>{t("settings.cancel")}</button>
        <button type="button" className={s.dangerBtn} disabled={resetting} onClick={() => resetTotp(askingTotp)}>{t("settings.totpResetConfirm")}</button>
      </div>
    </SettingsDialog>
  );
}
