"use client";
// The messages above the Members table: a person held or invited, the one-time login code, refusals, and the
// text to send a person after an erasure.
import type { ReactNode } from "react";
import { useT } from "@/i18n/client";
import type { MembersState } from "./useMembersView";
import s from "./settings.module.css";
import styles from "./MembersView.module.css";

/** One line: what was done, or why it was not. */
const Done = ({ testId, children }: { testId?: string; children: ReactNode }) => <p className={s.cardHint} role="status" data-testid={testId}>{children}</p>;
const Refused = ({ children }: { children: ReactNode }) => <p className={s.fieldError} role="alert">{children}</p>;

/** The one-time login code of the person just added. It is shown when no mail carried it, or the mail did not go out. */
function CodeNotice({ v, name, code }: { v: MembersState; name: string; code: string }) {
  const t = useT();
  const { coded, copied, setCopied } = v;
  if (coded.mailed === true) return <Done>{t("settings.invited", { name })}</Done>;
  return (
    <>
      {coded.mailed === false ? <Refused>{t("settings.inviteMailFailed", { name, error: coded.mailError ?? "" })}</Refused> : null}
      <div className={`${s.card} ${styles.code}`} role="status">
        <strong>{t("settings.codeFor", { name })}</strong>
        <div className={styles.codeRow}>
          <span className={styles.codeValue}>{code}</span>
          <button type="button" className={s.save}
            onClick={() => { navigator.clipboard?.writeText(code).then(() => setCopied(true), () => {}); }}>{copied ? t("settings.copied") : t("settings.copy")}</button>
        </div>
        <span className={s.cardHint}>{t("settings.codeGive", { name })} {t("settings.codeOnce")}</span>
      </div>
    </>
  );
}

/** The text to send a person after an erasure. */
function ErasureReply({ name, copied, onCopy }: { name: string; copied: boolean; onCopy: (text: string) => void }) {
  const t = useT();
  const text = t("privacyPerson.replyText", { name });
  return (
    <div className={s.card} data-testid="member-erasure-reply">
      <h2 className={s.cardTitle}>{t("privacyPerson.replyTitle", { name })}</h2>
      <p className={s.cardHint}>{t("privacyPerson.replyHint")}</p>
      {text.split("\n\n").map((para) => <p key={para} className={s.dialogText}>{para}</p>)}
      <button type="button" className={s.soft} data-testid="member-erasure-reply-copy" onClick={() => onCopy(text)}>{t(copied ? "privacyPerson.replyCopied" : "privacyPerson.replyCopy")}</button>
    </div>
  );
}

export function MemberNotices({ v }: { v: MembersState }) {
  const t = useT();
  const { coded, removed, seated, roled, totpMsg, privacyMsg, reply, replyCopied, copyReply } = v;
  const TotpLine = totpMsg?.ok ? Done : Refused;
  return (
    <>
      {coded.held && coded.name ? <Done testId="settings-member-held">{t("settingsSetupOpen.heldAdded", { name: coded.name })}</Done> : null}
      {coded.code && coded.name ? <CodeNotice v={v} name={coded.name} code={coded.code} /> : null}
      {coded.warnings?.map((w) => <p key={w} className={s.cardHint}>{w}</p>)}
      {coded.error ? <Refused>{coded.error}</Refused> : null}
      {removed && (removed.ok ? <Done>{removed.data}</Done> : <Refused>{removed.error}</Refused>)}
      {seated && !seated.ok ? <Refused>{seated.error}</Refused> : null}
      {roled && !roled.ok ? <Refused>{roled.error}</Refused> : null}
      {totpMsg ? <TotpLine>{totpMsg.text}</TotpLine> : null}
      {privacyMsg ? <Done testId="member-privacy-status">{privacyMsg}</Done> : null}
      {reply ? <ErasureReply name={reply.name} copied={replyCopied} onCopy={copyReply} /> : null}
      {roled?.ok ? <Done>{roled.data}</Done> : null}
    </>
  );
}
