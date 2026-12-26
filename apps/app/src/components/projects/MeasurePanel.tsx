"use client";
// The measure checks 30 and 90 days after done: each with its number, its verdict and who confirmed it.
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import type { ReducedProject } from "@/features/projects/types";
import { measureShown } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { measureView } from "@/features/projects/measure-view";
import { idViewerOf } from "@/components/workspace/viewer";
import { useRights } from "./parts";
import { MeasureCheck } from "./MeasureCheck";
import styles from "./Projects.module.css";

export function MeasurePanel({ p }: { p: ReducedProject }) {
  const { S } = useWorkspace();
  const viewer = useViewer();
  const t = useT();
  const r = useRights(p);
  const view = measureView(p, S, idViewerOf(viewer), S.day);
  if (!measureShown(S.rules)) return null;
  const noNumber = p.baseline?.none === true && p.doneDay !== null;
  const stoppedFirst = p.checks.length === 0 && !noNumber && p.stopped !== null;
  // Nothing empty is drawn (DESIGN_RULES §1): without a check, a stop or a "no number possible" the panel has nothing to say.
  if (p.checks.length === 0 && !noNumber && !stoppedFirst) return null;
  // One filled button per screen (DESIGN_RULES §9): the earliest number this viewer may confirm gets it; a later one waits, quiet.
  const firstConfirm = p.checks.find((c) => p.measures.some((m) => m.check === c.check && !m.sentBack && !m.confirmed) && r.confirm(c.check))?.check ?? null;
  return (
    <section className={styles.panel} aria-labelledby={"measure-" + p.id}>
      <h2 id={"measure-" + p.id} className={styles.h2}>{t("projects.measureTitle")}</h2>
      {noNumber && <p className={styles.emptyLine}>{t("projects.notMeasuredNoNumber")} {p.baseline?.none ? p.baseline.why : ""}</p>}
      {stoppedFirst && <p className={styles.emptyLine}>{t("projects.stoppedBeforeMeasured")}</p>}
      {p.checks.map((c) => <MeasureCheck key={c.check} p={p} c={c} flags={view.measures.find((x) => x.check === c.check)} primary={c.check === firstConfirm} />)}
    </section>
  );
}
