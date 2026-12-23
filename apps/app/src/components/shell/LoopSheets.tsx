"use client";
// The sheets of the discussion stage and the yes that opens a project (docs/plans/2026-10-15_idea-to-project.md
// sections 1-2): "Discuss first", "Invite more", "Check in" and "Yes, do it". They open through
// ctx.openSheet like every other sheet (InputSheet hands these four kinds here) and keep their own
// draft state, because each has more fields than the shared sheet carries. Every confirm is one act.*.
import { useSheet, useWorkspace } from "@/components/workspace/contexts";
import { AcceptSheet } from "./AcceptSheet";
import { CheckinSheet } from "./CheckinSheet";
import { DiscussSheet } from "./DiscussSheet";
import { InviteSheet } from "./InviteSheet";
import { MergeSheet } from "./MergeSheet";

export const LOOP_SHEETS = ["discuss", "invite", "checkin", "accept", "merge"] as const;

export function LoopSheet() {
  const { S } = useWorkspace();
  const sheet = useSheet();
  const c = sheet ? S.cases.find((x) => x.id === sheet.id) : undefined;
  if (!sheet || !c) return null;
  // Keyed by case: a sheet opened for another case starts from its own draft.
  if (sheet.kind === "discuss" && c.status === "open") return <DiscussSheet key={c.id} c={c} />;
  if (sheet.kind === "invite" && c.status === "discussion") return <InviteSheet key={c.id} c={c} />;
  if (sheet.kind === "checkin" && c.status === "discussion" && c.discussion && !c.discussion.ready) return <CheckinSheet key={c.id} c={c} />;
  if (sheet.kind === "accept") return <AcceptSheet key={c.id} c={c} />;
  if (sheet.kind === "merge") return <MergeSheet key={c.id} c={c} />;
  return null;
}
