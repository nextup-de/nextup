"use client";

import { useState } from "react";
import { useAct, useWorkspace } from "@/components/workspace/contexts";
import { PersonFace } from "@/components/ui/elements";
import { commentThreads, type CommentThread } from "@/features/projects/step-panel";
import type { ReducedProject, Step } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { useRights, useSend } from "../../parts";
import { CommentComposer } from "./CommentComposer";
import styles from "./Panel.module.css";

export function Comments({ p, step, draftComment }: { p: ReducedProject; step: Step; draftComment?: string }) {
  const { f } = useWorkspace();
  const act = useAct();
  const t = useT();
  const rights = useRights(p);
  const send = useSend(p);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const canComment = rights.check("project.step.commented", { stepId: step.id, text: "-" }).ok;
  const post = (text: string, replyTo?: string) => send("project.step.commented", { stepId: step.id, text, ...(replyTo ? { replyTo } : {}) }, () => act.project.stepComment(p.id, step.id, text, replyTo));
  const renderThread = (node: CommentThread): React.ReactNode => <div key={node.id} className={styles.section}>
    <div className={styles.comment}>
      <PersonFace name={node.by} size="sm" />
      <div className={styles.commentBody}>
        <span className={styles.hint}><strong>{node.by}</strong> · {f(node.day)}</span>
        <p>{node.text}</p>
        {canComment && <div><button type="button" className={styles.link} onClick={() => setReplyTo(node.id)}>{t("projectSteps.reply")}</button></div>}
        {canComment && replyTo === node.id && <CommentComposer key={node.id} reply={node} initialText={`@${node.by} `} post={post} onCancel={() => setReplyTo(null)} />}
      </div>
    </div>
    {node.replies.length > 0 && <div className={styles.replies}>{node.replies.map(renderThread)}</div>}
  </div>;
  if (!step.comments.length && !canComment) return null;
  return <section className={styles.section} aria-label={t("projectSteps.comments")}>
    <h3>{t("projectSteps.comments")}</h3>
    {commentThreads(step).map(renderThread)}
    {canComment && <CommentComposer key={draftComment ?? ""} initialText={draftComment} post={post} />}
  </section>;
}
