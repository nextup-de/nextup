"use client";
// The column beside an idea (Paper "Progress · idea · Progress page", "KEEP · Inbox idea · steps open"): what the feed says about it - how many
// stand behind it, how many comments, the latest one and a box to add one - and its history, newest first, each version marked, with Compare
// opening the two versions side by side and Restore saving an older one as the next (Paper "Progress · idea · Compare versions"). Facts from
// the log and the reduced case; who may comment or revise is asked of the rights code.
import type { ReducedCase } from "@/features/cases/reducer";
import { FeedCard } from "./FeedCard";
import { HistoryCard } from "./HistoryCard";

export function IdeaSide({ c }: { c: ReducedCase }) {
  return (
    <>
      <FeedCard c={c} />
      <HistoryCard c={c} />
    </>
  );
}
