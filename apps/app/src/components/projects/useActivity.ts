"use client";
// What the two Activity views of a project share (ActivityPanel.tsx, hub/team/Activity.tsx): what was said and what happened in one feed, newest
// first, its count, and the comment being written. Each view keeps its own markup and styles.
import { useState, type FormEvent } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import type { ReducedProject } from "@/features/projects/types";
import { timelineOf } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { useSend } from "./parts";

export type FeedItem = { kind: "comment" | "event"; id: string; by: string; text: string; day: number };

/** Rows shown before "Show all". */
const FIRST = 8;

export function useActivity(p: ReducedProject) {
  const { act } = useDemo();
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
  const comments = feed.filter((x) => x.kind === "comment").length;
  const events = feed.length - comments;

  return {
    shown: more ? feed : feed.slice(0, FIRST),
    /** "2 comments · 5 events", without the part that is zero. */
    summary: [comments ? t("projects.commentCount", { count: comments }) : "", events ? t("projects.eventCount", { count: events }) : ""].filter(Boolean).join(" · "),
    /** The words of the button under a long feed; null when everything shows anyway. */
    moreLabel: feed.length > FIRST ? (more ? t("projects.showLess") : t("projects.showAll", { count: feed.length })) : null,
    toggleMore: () => setMore(!more),
    text, setText,
    submit(e: FormEvent) {
      e.preventDefault();
      if (send("project.commented", { text }, () => act.project.comment(p.id, text.trim()))) setText("");
    },
  };
}
