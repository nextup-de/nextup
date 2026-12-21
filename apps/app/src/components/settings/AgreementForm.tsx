"use client";
// The small form on the Agreements card that records one agreement: signed (date, who signed) or, where that
// is allowed, not needed with a reason. The server checks the fields again and writes the audit row.
import { useState, useTransition } from "react";
import { NOT_NEEDED_ALLOWED, REASON_MAX, SIGNER_MAX, type AgreementKind, type AgreementRecord } from "@/features/pilot/agreements";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { recordAgreementAction, type AgreementResult } from "@/server/actions/settings/agreements";
import s from "./settings.module.css";
import styles from "./Agreements.module.css";

const ERROR: Record<Exclude<AgreementResult, { ok: true }>["error"], MessageKey> = {
  date: "settingsGoLive.agreementErrDate", future: "settingsGoLive.agreementErrFuture", signer: "settingsGoLive.agreementErrSigner",
  reason: "settingsGoLive.agreementErrReason", kind: "settingsGoLive.agreementErrFailed", status: "settingsGoLive.agreementErrFailed",
  forbidden: "settingsGoLive.agreementErrFailed", failed: "settingsGoLive.agreementErrFailed", "errors.badInput": "errors.badInput",
};

type Props = { slug: string; kind: AgreementKind; record: AgreementRecord | undefined; onDone: () => void; onCancel: () => void };

export function AgreementForm({ slug, kind, record, onDone, onCancel }: Props) {
  const t = useT();
  const [status, setStatus] = useState<"signed" | "notNeeded">(record?.status ?? "signed");
  const [date, setDate] = useState(record?.status === "signed" ? record.date : "");
  const [signer, setSigner] = useState(record?.status === "signed" ? record.signer : "");
  const [reason, setReason] = useState(record?.status === "notNeeded" ? record.reason : "");
  const [error, setError] = useState<MessageKey | null>(null);
  const [pending, start] = useTransition();
  const notNeeded = NOT_NEEDED_ALLOWED[kind];
  const id = (f: string) => `agreement-${kind}-${f}`;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await recordAgreementAction(slug, status === "signed" ? { kind, status, date, signer } : { kind, status, reason });
      if (!r.ok) return setError(ERROR[r.error]);
      setError(null);
      onDone();
    });
  };

  return (
    <form className={styles.form} onSubmit={save} data-testid={`settings-agreement-form-${kind}`}>
      {notNeeded ? (
        <fieldset className={styles.choice}>
          <label><input type="radio" name={id("status")} checked={status === "signed"} onChange={() => setStatus("signed")} /> {t("settingsGoLive.agreementStatusSigned")}</label>
          <label><input type="radio" name={id("status")} checked={status === "notNeeded"} onChange={() => setStatus("notNeeded")} data-testid={`settings-agreement-notneeded-${kind}`} /> {t(kind === "works" ? "settingsGoLive.agreementStatusNoCouncil" : "settingsGoLive.agreementStatusNotNeeded")}</label>
        </fieldset>
      ) : null}
      {status === "signed" ? (
        <div className={styles.fields}>
          <label className={styles.field} htmlFor={id("date")}>
            <span>{t("settingsGoLive.agreementDate")}</span>
            <input id={id("date")} className={s.input} type="date" value={date} onChange={(e) => setDate(e.target.value)} required data-testid={`settings-agreement-date-${kind}`} />
          </label>
          <label className={styles.field} htmlFor={id("signer")}>
            <span>{t("settingsGoLive.agreementSigner")}</span>
            <input id={id("signer")} className={s.input} value={signer} maxLength={SIGNER_MAX} onChange={(e) => setSigner(e.target.value)} required aria-describedby={id("signer-hint")} data-testid={`settings-agreement-signer-${kind}`} />
            <span id={id("signer-hint")} className={s.help}>{t("settingsGoLive.agreementSignerHint")}</span>
          </label>
        </div>
      ) : (
        <label className={styles.field} htmlFor={id("reason")}>
          <span>{t("settingsGoLive.agreementReason")}</span>
          <input id={id("reason")} className={s.input} value={reason} maxLength={REASON_MAX} onChange={(e) => setReason(e.target.value)} required data-testid={`settings-agreement-reason-${kind}`} />
        </label>
      )}
      {error ? <p className={s.fieldError} role="alert">{t(error)}</p> : null}
      <div className={styles.buttons}>
        <button type="submit" className={s.save} disabled={pending} data-testid={`settings-agreement-save-${kind}`}>{t("settingsGoLive.agreementSave")}</button>
        <button type="button" className={s.soft} disabled={pending} onClick={onCancel}>{t("settingsGoLive.agreementCancel")}</button>
      </div>
    </form>
  );
}
