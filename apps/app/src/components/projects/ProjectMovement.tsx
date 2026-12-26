"use client";
// /progress, "Movement since baseline" (docs/plans/2026-10-15_idea-to-project.md §4): the real number
// before and after for every measured project, with the computed verdict - worse ones too - and the
// Wait ledger past the decision: late starts, measures owed, projects without a number, and how long
// a yes waits for its start and a done project for its first measure. Counts and medians only.
import Link from "next/link";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { SectionCard } from "@/components/ui/elements";
import { projectLabel } from "@/features/projects/selectors";
import { betterText, changeText, fmtNumber, measuredProjects, movement, projectWaits, visibleProjectsFor, type WaitStat } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import type { Locale, T } from "@/i18n";
import { idViewerOf } from "@/components/workspace/viewer";
import { VerdictChip } from "./parts";
import ui from "@/components/dashboard/shared/ui.module.css";
import styles from "./Projects.module.css";

const days = (n: number | null, t: T, locale: Locale) => (n === null ? "" : t("projects.waitDays", { count: n, value: fmtNumber(n, locale) }));
// A tile says what it counts and what still waits; how the median is made is its tooltip (DESIGN_RULES §9, no explaining line).
const waitStill = (w: WaitStat, still: string) => (w.waiting ? " · " + w.waiting + " " + still : "");
const waitHow = (w: WaitStat, t: T) => (w.n ? t("projects.waitMedian", { count: w.n }) : t("projects.waitNothing"));

export function ProjectMovement() {
  const viewer = useViewer();
  const { S, demo, href } = useWorkspace();
  const t = useT();
  const locale = useLocale();
  const list = visibleProjectsFor(S, idViewerOf(viewer), demo);
  const measured = measuredProjects(list);
  const waits = projectWaits(list);
  const L = S.ledger;
  // The Wait card shows only the numbers that say something; with none, the card goes too (lib/utils/quiet.ts).
  const hasWait = waits.started.medianDays !== null || waits.measured.medianDays !== null || L.projectsEscalated > 0 || L.measuresOwed > 0 || L.unmeasured > 0;

  return (
    <div className={styles.split}>
      <SectionCard title={t("projects.movementTitle")}>
        {measured.length === 0 && <div className={ui.emptyLine}>{t("projects.movementEmpty", { count: S.rules.measureDays[0] })}</div>}
        <div className={ui.list}>
          {measured.map((p) => (
            <div key={p.id} className={ui.listRow}>
              <div className={ui.between}>
                <Link href={href("/projects/" + p.id)} className={styles.link}>{projectLabel(p)} · {p.title}</Link>
                <VerdictChip verdict={p.verdict} />
              </div>
              {p.baseline && !p.baseline.none && <div className={ui.rowMeta} title={betterText(p.baseline.better, locale)}>{p.baseline.metric}</div>}
              {/* The latest check only: the earlier ones are on the project's own page (one fact once, DESIGN_RULES §9). */}
              <div className={`${ui.chips} ${styles.moves}`}>
                {p.measures.slice(-1).map((m) => (
                  <span key={m.check} className={styles.move}>
                    <span className={styles.label}>{m.check} {t("projects.unitDays")}</span> {movement(p.baseline, m, locale)}
                    {m.changePct !== null && <span className={styles.change} data-verdict={m.verdict}>{changeText(m.changePct, locale)}</span>}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      {hasWait && <SectionCard title={t("projects.waitTitle")}>
        <div className={ui.grid2}>
          {waits.started.medianDays !== null && <div className={ui.tile} title={waitHow(waits.started, t)}><div className={ui.tileV}>{days(waits.started.medianDays, t, locale)}</div><div className={ui.tileL}>{t("projects.waitDecidedStarted")}{waitStill(waits.started, t("projects.waitNotStarted"))}</div></div>}
          {waits.measured.medianDays !== null && <div className={ui.tile} title={waitHow(waits.measured, t)}><div className={ui.tileV}>{days(waits.measured.medianDays, t, locale)}</div><div className={ui.tileL}>{t("projects.waitDoneMeasured")}{waitStill(waits.measured, t("projects.waitFirstCheck"))}</div></div>}
          {L.projectsEscalated > 0 && <div className={ui.tile}><div className={ui.tileV} data-hot="true">{L.projectsEscalated}</div><div className={ui.tileL}>{t("projects.waitEscalated")}</div></div>}
          {L.measuresOwed > 0 && <div className={ui.tile}><div className={ui.tileV} data-hot="true">{L.measuresOwed}</div><div className={ui.tileL}>{t("projects.waitOwed")}</div></div>}
          {L.unmeasured > 0 && <div className={ui.tile}><div className={ui.tileV}>{L.unmeasured}</div><div className={ui.tileL}>{t("projects.waitUnmeasured")}</div></div>}
        </div>
      </SectionCard>}
    </div>
  );
}
