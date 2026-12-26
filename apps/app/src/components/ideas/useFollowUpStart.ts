"use client";
import { useEffect, useRef } from "react";
import { followDraft } from "@/features/cases/links";
import { segsContext, splitSegs } from "@/features/ideas/prompts";
import type { RaiseState } from "./useRaiseState";

/** The follow-up starts with the old title as its line and the editable context about the answer, while both are empty. */
export function useFollowUpStart({ follows, stage, startText, setStartText, segs, setSegs, t }: RaiseState) {
  const followed = useRef<string | null>(null); // the follow-up whose start was filled in: once, so a person's own edits are never overwritten
  useEffect(() => {
    if (!follows || followed.current === follows.id || stage !== "start") return;
    followed.current = follows.id;
    if (startText.trim() || segsContext(segs).trim()) return;
    const start = followDraft(follows, t);
    setStartText(start.text);
    setSegs(splitSegs(start.context));
  }, [follows, stage, startText, segs, t, setStartText, setSegs]);
}
