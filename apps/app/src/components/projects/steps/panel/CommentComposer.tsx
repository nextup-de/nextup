"use client";
// The box a comment or a reply on a step is written in (Comments).
import { useState } from "react";
import type { CommentThread } from "@/features/projects/step-panel";
import { useT } from "@/i18n/client";
import styles from "./Panel.module.css";

export function CommentComposer({ initialText = "", reply, post, onCancel }: {
  initialText?: string; reply?: CommentThread; post: (text: string, replyTo?: string) => boolean; onCancel?: () => void;
}) {
  const t = useT();
  const [text, setText] = useState(initialText);
  return <form className={styles.composer} aria-label={reply ? t("projectSteps.replyingTo", { name: reply.by }) : t("projectSteps.writeComment")} onSubmit={(e) => {
    e.preventDefault();
    const body = text.trim();
    if (body && body.length <= 2000 && post(body, reply?.id)) { setText(""); onCancel?.(); }
  }} onKeyDown={(e) => {
    if (e.key === "Escape" && onCancel) { e.preventDefault(); e.stopPropagation(); onCancel(); }
  }}>
    {reply && <span className={styles.hint}>{t("projectSteps.replyingTo", { name: reply.by })}</span>}
    <textarea className="nh-input" aria-label={t("projectSteps.writeComment")} placeholder={t("projectSteps.writeComment")} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={2} autoFocus={!!reply} />
    <div className={styles.row}>
      <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={!text.trim()}>{t(reply ? "projectSteps.reply" : "projectSteps.postComment")}</button>
      {onCancel && <button type="button" className={styles.link} onClick={onCancel}>{t("projectSteps.cancelReply")}</button>}
    </div>
  </form>;
}
