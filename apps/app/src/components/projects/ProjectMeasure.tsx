"use client";
// Honest before vs. after (docs/plans/2026-10-15_idea-to-project.md §4-5): the baseline before the
// start - or "no number possible" and why -, the checks 30 and 90 days after done with the verdict the
// numbers give (shown when worse too), and the reward by the company's own rule.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAct, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { Pill } from "@/components/dashboard/shared/primitives";
import { Fold } from "@/components/ui/elements";
import { newId, type EventPayload } from "@/features/cases/events";
import type { ReducedProject } from "@/features/projects/types";
import { baselineText, fmtNumber, type BaselineHint } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { appendEventAction } from "@/server/actions/events";
import { measureView } from "@/features/projects/measure-view";
import { idViewerOf } from "@/components/workspace/viewer";
import { useRights, useSend } from "./parts";
import { waitsForName } from "./draft/waitsFor";
import { BaselineForm } from "./BaselineForm";
import { useBaselineForm } from "./useBaselineForm";
import styles from "./Projects.module.css";

export { MeasurePanel } from "./MeasurePanel";
export { RewardPanel } from "./RewardPanel";

export function BaselinePanel({ p, hint }: { p: ReducedProject; hint: BaselineHint | null }) {
  const viewer = useViewer();
  const { f, S, serverMode, tenant } = useWorkspace();
  const act = useAct();
  const { showToast } = useShell();
  const t = useT();
  const locale = useLocale();
  const r = useRights(p);
  const send = useSend(p);
  const router = useRouter();
  const b = p.baseline;
  // Where a reward is possible the number waits for a second person before the start.
  const bv = measureView(p, S, idViewerOf(viewer), S.day, locale).baseline;
  const confirmBaseline = () => {
    const payload: EventPayload = bv.revisionId ? { baselineEventId: bv.revisionId } : {};
    send("project.baseline.confirmed", payload, () => {
      if (!serverMode) { act.project.confirmBaseline(p.id); return; }
      void appendEventAction({ slug: tenant.slug, id: newId("e"), type: "project.baseline.confirmed", target: p.id, payload }).then((res) => {
        if (res.ok) router.refresh(); else showToast(res.error);
      });
    });
  };
  const [editing, setEditing] = useState(false);
  const form = useBaselineForm(p, hint, () => setEditing(false));
  const open = r.baseline && (!b || editing);

  return (
    <section className={styles.panel} aria-labelledby={"baseline-" + p.id}>
      <h2 id={"baseline-" + p.id} className={styles.h2}>{t("projects.stageBaseline")}</h2>
      {/* The number, one chip, one button (DESIGN_RULES §9); who took it, what it measures and its source wait in Details. */}
      {b && (
        <div className={styles.checkHead}>
          <span className={styles.big}>{b.none ? t("projects.noNumberPossible") : fmtNumber(b.value, locale) + (b.unit ? " " + b.unit : "")}</span>
          {/* Waiting for a second person: whoever may confirm sees the chip and the button; everyone else reads who it waits for. */}
          {bv.needsConfirm && (bv.canConfirm
            ? <span data-testid="baseline-waits"><Pill tone="soft">{t("projects.verdictNotConfirmed")}</Pill></span>
            : <span className={styles.muted} data-testid="baseline-waits">{t("projects.baselineWaitsFor", { name: waitsForName(p, S, t, locale) })}</span>)}
          {bv.needsConfirm && bv.canConfirm && (
            <button type="button" className={`nh-btn nh-btn-primary nh-btn-sm ${styles.checkMove}`} data-testid="baseline-confirm" onClick={confirmBaseline}>{t("projectResult.baselineConfirm")}</button>
          )}
        </div>
      )}
      {b && !editing && (
        <Fold summary={t("projects.checkDetails")} name="baseline-details">
          <span className={styles.muted}>{b.none ? b.why : baselineText(b, locale).split(" · ").slice(1).join(" · ") + (b.source ? " · " + t("projects.baselineSourceIs", { source: b.source }) : "")}</span>
          <span className={styles.muted}>{t("projects.baselineTaken", { day: f(b.day), name: b.by })}</span>
          {!b.none && bv.confirmed && <span className={styles.muted} data-testid="baseline-confirmed">{t("projectResult.baselineConfirmed", { name: bv.confirmed.byName, date: f(bv.confirmed.day) })}</span>}
          {r.baseline && <span><button type="button" className={styles.quiet} onClick={() => setEditing(true)}>{t("projects.takeAgain")}</button></span>}
        </Fold>
      )}
      {!b && !r.baseline && <p className={styles.emptyLine}>{t("projects.baselineNotTaken")}</p>}
      {open && <BaselineForm p={p} hint={hint} form={form} editing={editing} onCancel={() => setEditing(false)} />}
    </section>
  );
}
