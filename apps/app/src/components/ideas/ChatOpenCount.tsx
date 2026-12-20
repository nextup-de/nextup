"use client";
// Above the raise chat's rail, or as a pill on a phone (RaiseChat.tsx, ChatRail.tsx). Props in, JSX out.
import { useT } from "@/i18n/client";
import type { Topic } from "@/features/ideas/raise";

// How many points are still to answer - publishing waits for 0 - or "done". Above the rail; on a phone,
// where the rail does not fit, as a pill above the composer.
export function ChatOpenCount({ gaps, className }: { gaps: Topic[]; className: string }) {
  const t = useT();
  const left = gaps.filter((g) => g.status === "open" || g.status === "active").length;
  return <span className={className} data-done={left === 0 || undefined} aria-live="polite">{left ? t("ideas.chatPointsOpen", { n: left }) : t("ideas.chatPointsDone")}</span>;
}
