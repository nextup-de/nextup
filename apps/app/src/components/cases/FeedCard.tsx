"use client";
import { useState } from "react";
import { useAct, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { actorOf } from "@/components/workspace/viewer";
import { actorLabel } from "@/features/cases/actor-label";
import { eventsOnTarget } from "@/features/cases/on-target";
import { mayAppend } from "@/features/cases/permissions";
import type { ReducedCase } from "@/features/cases/reducer";
import { affectedOn } from "@/features/cases/selectors";
import { useLocale, useT } from "@/i18n/client";
import styles from "./IdeaSide.module.css";

/** `flat`: inside another card (the phone's Feed tab, Paper "Phone · Inbox idea"): no card of its own. */
export function FeedCard({ c, flat = false }: { c: ReducedCase; flat?: boolean }) {
  const viewer = useViewer();
  const { log, S, tenant } = useWorkspace();
  const act = useAct();
  const t = useT();
  const locale = useLocale();
  const [text, setText] = useState("");
  const backers = affectedOn(log, c.id);
  // The idea's own comments, not a step's chat (those stay with their step).
  const comments = eventsOnTarget(log, c.id).filter((e) => e.type === "case.commented" && e.payload.stepId === undefined && (e.payload.text ?? "").trim() !== "");
  const last = comments[comments.length - 1];
  const may = mayAppend(actorOf(viewer), { type: "case.commented", target: c.id, payload: { text: "-" } }, S, locale).ok;
  const names = backers.map((b) => b.name);
  const who = names.length === 0 ? null : names.length <= 2 ? t("inbox.sideSupportTwo", { names: names.join(t("inbox.sideAnd")) }) : t("inbox.sideSupportMore", { names: names.slice(0, 2).join(", "), n: names.length - 2 });
  const post = () => { const s = text.trim(); if (!s) return; act.comment(c.id, s); setText(""); };
  return (
    <section className={styles.card} aria-label={t("inbox.sideFeedTitle")} data-testid="idea-feed-card" data-flat={flat || undefined}>
      <h2 className={styles.title}>{t("inbox.sideFeedTitle")}</h2>
      {/* Nobody behind it and nothing said yet: no two zeros, the field to say something is enough (DESIGN_RULES §9). */}
      {(backers.length > 0 || comments.length > 0) && <div className={styles.stats}>
        <div className={styles.stat}><span className={styles.statN}>{backers.length}</span><span className={styles.statL}>{t("inbox.sideSupporters", { n: backers.length })}</span></div>
        <div className={styles.stat}><span className={styles.statN}>{comments.length}</span><span className={styles.statL}>{t("inbox.sideComments", { n: comments.length })}</span></div>
      </div>}
      {who && <p className={styles.line}>{who}</p>}
      {last && <p className={styles.quote}>{actorLabel(last, tenant.actorLabels)}: “{last.payload.text}”</p>}
      {may && (
        <form className={styles.post} onSubmit={(e) => { e.preventDefault(); post(); }}>
          <input className={styles.input} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("inbox.sideAddComment")} aria-label={t("inbox.sideAddComment")} />
          <button type="submit" className={`nh-btn nh-btn-ghost ${styles.postBtn}`} disabled={!text.trim()}>{t("inbox.sidePost")}</button>
        </form>
      )}
    </section>
  );
}
