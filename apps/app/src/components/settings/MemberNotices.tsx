"use client";
// The messages above the Members table: a person held or invited, the one-time login code, refusals, and the
// text to send a person after an erasure.
import { useT } from "@/i18n/client";
import type { MembersState } from "./useMembersView";
import s from "./settings.module.css";
import styles from "./MembersView.module.css";

export function MemberNotices({ v }: { v: MembersState }) {
  const t = useT();
  const { coded, copied, setCopied, removed, seated, roled, totpMsg, privacyMsg, reply, replyCopied, copyReply } = v;
  const fresh = coded.code && coded.name ? { name: coded.name, code: coded.code } : null;
  // The code is shown when no mail carried it, or the mail did not go out.
  const mailedOk = coded.mailed === true;
  return (
    <>
      {coded.held && coded.name ? <p className={s.cardHint} role="status" data-testid="settings-member-held">{t("settingsSetupOpen.heldAdded", { name: coded.name })}</p> : null}
      {fresh && mailedOk ? <p className={s.cardHint} role="status">{t("settings.invited", { name: fresh.name })}</p> : null}
      {fresh && coded.mailed === false ? (
        <p className={s.fieldError} role="alert">{t("settings.inviteMailFailed", { name: fresh.name, error: coded.mailError ?? "" })}</p>
      ) : null}
      {fresh && !mailedOk ? (
        <div className={`${s.card} ${styles.code}`} role="status">
          <strong>{t("settings.codeFor", { name: fresh.name })}</strong>
          <div className={styles.codeRow}>
            <span className={styles.codeValue}>{fresh.code}</span>
            <button type="button" className={s.save}
              onClick={() => { navigator.clipboard?.writeText(fresh.code).then(() => setCopied(true), () => {}); }}>{copied ? t("settings.copied") : t("settings.copy")}</button>
          </div>
          <span className={s.cardHint}>{t("settings.codeGive", { name: fresh.name })} {t("settings.codeOnce")}</span>
        </div>
      ) : null}
      {coded.warnings?.map((w) => <p key={w} className={s.cardHint}>{w}</p>)}
      {coded.error ? <p className={s.fieldError} role="alert">{coded.error}</p> : null}
      {removed && !removed.ok ? <p className={s.fieldError} role="alert">{removed.error}</p> : null}
      {removed?.ok ? <p className={s.cardHint} role="status">{removed.data}</p> : null}
      {seated && !seated.ok ? <p className={s.fieldError} role="alert">{seated.error}</p> : null}
      {roled && !roled.ok ? <p className={s.fieldError} role="alert">{roled.error}</p> : null}
      {totpMsg ? <p className={totpMsg.ok ? s.cardHint : s.fieldError} role={totpMsg.ok ? "status" : "alert"}>{totpMsg.text}</p> : null}
      {privacyMsg ? <p className={s.cardHint} role="status" data-testid="member-privacy-status">{privacyMsg}</p> : null}
      {reply ? (
        <div className={s.card} data-testid="member-erasure-reply">
          <h2 className={s.cardTitle}>{t("privacyPerson.replyTitle", { name: reply.name })}</h2>
          <p className={s.cardHint}>{t("privacyPerson.replyHint")}</p>
          {t("privacyPerson.replyText", { name: reply.name }).split("\n\n").map((para) => <p key={para} className={s.dialogText}>{para}</p>)}
          <button type="button" className={s.soft} data-testid="member-erasure-reply-copy" onClick={() => copyReply(t("privacyPerson.replyText", { name: reply.name }))}>{t(replyCopied ? "privacyPerson.replyCopied" : "privacyPerson.replyCopy")}</button>
        </div>
      ) : null}
      {roled?.ok ? <p className={s.cardHint} role="status">{roled.data}</p> : null}
    </>
  );
}
