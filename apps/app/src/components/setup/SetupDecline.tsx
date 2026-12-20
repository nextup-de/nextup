"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import { REASON_MAX } from "@/features/settings/declined";
import type { LineDecline } from "@/features/settings/setup-phases";
import { declineSystemAction, reopenSystemAction, type DeclineResult } from "@/server/actions/settings/declined";
import s from "./SetupOverview.module.css";

/** "We do not use this" with its one-line reason, or "Use it after all" (Q9.1). Only shown to whoever can act. */
export function SetupDecline({ slug, decline }: { slug: string; decline: LineDecline }) {
  const t = useT();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<MessageKey | null>(null);
  const [pending, start] = useTransition();
  const done = (r: DeclineResult) => {
    if (!r.ok) return setError(r.error === "reason" ? "settingsSetupPhases.declineErrReason" : "settingsSetupPhases.declineErrFailed");
    setError(null); setAsking(false); setReason("");
    router.refresh();
  };
  const err = error ? <p className={s.declineError} role="alert">{t(error)}</p> : null;
  if (decline.declined) {
    return (
      <div className={s.decline}>
        <button type="button" className={s.textButton} disabled={pending} onClick={() => start(async () => done(await reopenSystemAction(slug, decline.system)))} data-testid={`setup-reopen-${decline.system}`}>
          {t("settingsSetupPhases.reopenButton")}
        </button>
        {err}
      </div>
    );
  }
  if (!asking) {
    return (
      <div className={s.decline}>
        <button type="button" className={s.textButton} onClick={() => setAsking(true)} data-testid={`setup-decline-${decline.system}`}>{t("settingsSetupPhases.declineButton")}</button>
      </div>
    );
  }
  const id = `setup-decline-reason-${decline.system}`;
  return (
    <form className={s.declineForm} onSubmit={(e) => { e.preventDefault(); start(async () => done(await declineSystemAction(slug, decline.system, reason))); }}>
      <label className={s.declineLabel} htmlFor={id}>{t("settingsSetupPhases.declineReason")}</label>
      <div className={s.declineRow}>
        <input id={id} className={s.declineInput} value={reason} maxLength={REASON_MAX} required autoFocus onChange={(e) => setReason(e.target.value)} data-testid={`${id}`} />
        <button type="submit" className={s.quiet} disabled={pending} data-testid={`setup-decline-save-${decline.system}`}>{t("settingsSetupPhases.declineSave")}</button>
        <button type="button" className={s.textButton} disabled={pending} onClick={() => { setAsking(false); setError(null); }}>{t("settingsSetupPhases.declineCancel")}</button>
      </div>
      <p className={s.declineHint}>{t("settingsSetupPhases.declineHint")}</p>
      {err}
    </form>
  );
}
