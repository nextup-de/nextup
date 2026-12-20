"use client";
// The drawer to grant support access (for how long, why) or extend it.
import { EditDrawer } from "@/components/ui/elements";
import { SUPPORT_GRANT_CHOICES, SUPPORT_GRANT_DEFAULT_HOURS, SUPPORT_REASON_MAX } from "@/features/admin/support-code";
import { useT } from "@/i18n/client";
import { FORM, hoursKey } from "./supportLabels";
import type { SupportState } from "./useSupportAccess";
import s from "./settings.module.css";
import styles from "./SupportAccess.module.css";

export function SupportDialog({ v, dialog }: { v: SupportState; dialog: "grant" | "extend" }) {
  const t = useT();
  const { setDialog, pending, submit, error } = v;
  return (
    <EditDrawer
      title={t(dialog === "grant" ? "settingsSupport.grantTitle" : "settingsSupport.extendTitle")}
      closeLabel={t("settingsSupport.cancel")}
      onClose={() => setDialog(null)}
      testId="settings-support-dialog"
      foot={
        <>
          <button className={s.soft} type="button" onClick={() => setDialog(null)}>{t("settingsSupport.cancel")}</button>
          <button className={s.save} type="submit" form={FORM} disabled={pending} data-testid="settings-support-submit">{t(dialog === "grant" ? "settingsSupport.submitGrant" : "settingsSupport.submitExtend")}</button>
        </>
      }
    >
      <form id={FORM} className={styles.form} onSubmit={submit}>
        <fieldset className={styles.fieldset}>
          <legend className={s.label}>{t(dialog === "grant" ? "settingsSupport.forField" : "settingsSupport.extendField")}</legend>
          {SUPPORT_GRANT_CHOICES.map((h) => (
            <label key={h} className={styles.check}><input type="radio" name="hours" value={h} defaultChecked={h === SUPPORT_GRANT_DEFAULT_HOURS} data-testid={`settings-support-hours-${h}`} /> {t(hoursKey(h))}</label>
          ))}
        </fieldset>
        {dialog === "grant" ? (
          <label className={s.field}>
            <span className={s.label}>{t("settingsSupport.reasonField")}</span>
            <input className={s.input} name="reason" required maxLength={SUPPORT_REASON_MAX} autoComplete="off" data-testid="settings-support-reason" />
            <span className={s.help}>{t("settingsSupport.reasonHelp")}</span>
          </label>
        ) : null}
        <p className={s.cardHint}>{t(dialog === "grant" ? "settingsSupport.grantText" : "settingsSupport.extendText")}</p>
        {error ? <p className={s.fieldError} role="alert" data-testid="settings-support-error">{t(error)}</p> : null}
      </form>
    </EditDrawer>
  );
}
