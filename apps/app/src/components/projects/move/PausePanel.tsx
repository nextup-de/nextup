"use client";
// Pause a running project, for at most 20 working days, with why; while paused the banner says until when and why, and
// whoever may ends it early with Resume. A pause ends by itself on its last day.
import { useAct, useWorkspace } from "@/components/workspace/contexts";
import { Banner } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { useSend } from "../parts";
import styles from "./Move.module.css";
import { useMoveView } from "./useMoveView";

/** While paused: the banner, with Resume for whoever may. Pausing starts from the head's Manage menu (PauseForm). */
export function PausePanel({ p }: { p: ReducedProject }) {
  const { f } = useWorkspace();
  const act = useAct();
  const t = useT();
  const v = useMoveView(p);
  const send = useSend(p);
  if (v.paused) {
    return (
      <div className={styles.stack} role="status" data-testid="paused-banner">
        <Banner
          tone="info"
          action={v.canResume ? <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={() => send("project.resumed", {}, () => act.project.resume(p.id))}>{t("projectMove.resume")}</button> : undefined}
        >
          {t("projectMove.pausedBanner", { date: f(v.paused.until), why: v.paused.why })}
        </Banner>
      </div>
    );
  }
  return null;
}
