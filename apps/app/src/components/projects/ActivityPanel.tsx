"use client";
import { useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { PersonFace } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import { timelineOf } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { useSend } from "./parts";
import styles from "./Projects.module.css";

type FeedItem = { kind: "comment" | "event"; id: string; by: string; text: string; day: number };

/** What was said and what happened, in one feed: newest first, with the box to say something on top. */
export function ActivityPanel({ p }: { p: ReducedProject }) {
  const { act, f } = useDemo();
  const t = useT();
  const locale = useLocale();
  const send = useSend(p);
  const [text, setText] = useState("");
  const [more, setMore] = useState(false);
  // The project's history holds every event in the order it happened, seed and live, comments too:
  // read backwards, it is the feed, newest first.
  const lines = new Map(timelineOf(p, locale).map((l) => [l.id, l]));
  const feed = p.history.slice().reverse().flatMap((e): FeedItem[] => {
    if (e.type === "project.commented") return [{ kind: "comment", id: e.id, by: e.actor, text: e.payload.text ?? "", day: e.day }];
    const l = lines.get(e.id);
    return l ? [{ kind: "event", ...l }] : [];
  });
  const comments = feed.filter((x) => x.kind === "comment");
  const events = feed.filter((x) => x.kind === "event");
  const shown = more ? feed : feed.slice(0, 8);

  return (
    <section className={`${styles.panel} ${styles.activity}`} aria-labelledby={"activity-" + p.id}>
      <div className={styles.panelHead}>
        <h2 id={"activity-" + p.id} className={styles.h2}>{t("projects.activityTitle")}</h2>
        <span className={styles.muted}>{[comments.length ? t("projects.commentCount", { count: comments.length }) : "", events.length ? t("projects.eventCount", { count: events.length }) : ""].filter(Boolean).join(" · ")}</span>
      </div>
      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); if (send("project.commented", { text }, () => act.project.comment(p.id, text.trim()))) setText(""); }}>
        <textarea className={`nh-input nh-textarea ${styles.textarea}`} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("projects.commentPlaceholder")} aria-label={t("projects.comment")} maxLength={2000} />
        {text.trim() && <span className={styles.actionRow}><button type="submit" className="nh-btn nh-btn-primary nh-btn-sm">{t("projects.comment")}</button></span>}
      </form>
      <ol className={styles.feed}>
        {shown.map((x) => x.kind === "comment" ? (
          <li key={x.id} className={styles.feedComment}>
            <PersonFace name={x.by} size="sm" />
            <span className={styles.feedBody}>
              <span className={styles.commentBy}>{x.by} · {f(x.day)}</span>
              <span>{x.text}</span>
            </span>
          </li>
        ) : (
          <li key={x.id} className={styles.tl}>
            <span className={styles.tlDay}>{f(x.day)}</span>
            <span><span className={styles.strong}>{x.by}</span> {x.text}</span>
          </li>
        ))}
      </ol>
      {feed.length > 8 && <button type="button" className={styles.quietLink} onClick={() => setMore(!more)}>{more ? t("projects.showLess") : t("projects.showAll", { count: feed.length })}</button>}
    </section>
  );
}
