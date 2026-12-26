// The move view of the open project for whoever is looking (features/projects/move-view.ts), asked with the demo's own state.
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { moveView, type MoveView } from "@/features/projects/move-view";
import type { ReducedProject } from "@/features/projects/types";
import { useLocale } from "@/i18n/client";
import { actorOf } from "@/components/workspace/viewer";

export function useMoveView(p: ReducedProject): MoveView {
  const viewer = useViewer();
  const { S } = useWorkspace();
  const locale = useLocale();
  return moveView(p, S, actorOf(viewer), S.day, locale);
}
