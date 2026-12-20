"use client";
// The dialog to mark a person's export as delivered, with an optional note; it can be done once.
import { DELIVERY_NOTE_MAX } from "@/features/privacy/export";
import { useT } from "@/i18n/client";
import type { PrivacyState } from "./usePrivacySettings";
import s from "./settings.module.css";
import p from "./PrivacySettings.module.css";

type Marking = NonNullable<PrivacyState["marking"]>;

export function PrivacyDeliveredDialog({ v, marking }: { v: PrivacyState; marking: Marking }) {
  const t = useT();
  const { setMarking, pending, markDelivered } = v;
  return (
    <div className={s.scrim} onClick={() => setMarking(null)}>
      <div className={s.dialog} role="dialog" aria-modal="true" aria-labelledby="privacy-delivered-title" onClick={(e) => e.stopPropagation()} data-testid="settings-privacy-delivered-dialog">
        <h2 id="privacy-delivered-title" className={s.cardTitle}>{t("settingsPrivacy.deliveredTitle")}</h2>
        <p className={s.dialogText}>{t("settingsPrivacy.deliveredIntro")}</p>
        <label className={p.note}>
          <span className={s.label}>{t("settingsPrivacy.deliveredNote")}</span>
          <input className={s.input} type="text" maxLength={DELIVERY_NOTE_MAX} value={marking.note} placeholder={t("settingsPrivacy.deliveredNotePlaceholder")}
            onChange={(e) => setMarking({ ...marking, note: e.target.value })} data-testid="settings-privacy-delivered-note" />
          <span className={s.cardHint}>{t("settingsPrivacy.deliveredNoteHint")}</span>
        </label>
        <p className={s.dialogText}>{t("settingsPrivacy.deliveredOnce")}</p>
        {marking.error ? <p className={s.fieldError} role="alert">{marking.error}</p> : null}
        <div className={s.dialogButtons}>
          <button type="button" className={s.soft} onClick={() => setMarking(null)}>{t("settingsPrivacy.deliveredCancel")}</button>
          <button type="button" className={s.save} disabled={pending} onClick={markDelivered} data-testid="settings-privacy-delivered-save">{t("settingsPrivacy.markDelivered")}</button>
        </div>
      </div>
    </div>
  );
}
