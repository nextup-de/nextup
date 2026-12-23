"use client";
// The Overview's one card on how the project stands (Overview): its health, the steps as one bar, the time left, the result,
// this range's pace and the team.
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PersonFace } from "@/components/ui/elements";
import { useWorkspace } from "@/components/workspace/contexts";
import type { OverviewRange, overviewFacts, overviewHealth } from "@/features/projects/overview-view";
import type { ProjectPage, ReducedProject, StepColumn } from "@/features/projects/types";
import { euros, fmtNumber, movement, verdictWord } from "@/features/projects/views";
import { ADDABLE_PAGES } from "@/features/projects/pages";
import { nextLine, useRights } from "../../parts";
import { usePageActs } from "../../page/usePageActs";
import { useFormat, useLocale, useT } from "@/i18n/client";
import type { MoveKind } from "./NextMove";
import styles from "./Overview.module.css";

/** The bar's order: what is done first, then what moves, what is stuck, and what has not started. */
const BAR: StepColumn[] = ["done", "doing", "blocked", "todo"];
const FACES_SHOWN = 4;

export function OverviewPulse({ p, facts, health, range, moveKind, stepsPage, noSteps, allDone, boardLink }: {
  p: ReducedProject; facts: ReturnType<typeof overviewFacts>; health: ReturnType<typeof overviewHealth>; range: OverviewRange;
  moveKind: MoveKind | null; stepsPage: ProjectPage | null; noSteps: boolean; allDone: boolean; boardLink: ReactNode;
}) {
  const { S, f, href } = useWorkspace();
  const rights = useRights(p);
  const pageActs = usePageActs(p);
  const t = useT();
  const locale = useLocale();
  const fmt = useFormat();
  const router = useRouter();
  const columnLabel: Record<StepColumn, string> = { todo: t("projectHub.overviewToDo"), doing: t("projectHub.overviewDoing"), blocked: t("projectHub.overviewBlocked"), done: t("projectHub.overviewDone") };
  const rangeLabel: Record<OverviewRange, string> = { "7d": t("projectHub.overviewRange7Days"), "14d": t("projectHub.overviewRange14Days"), "30d": t("projectHub.overviewRange30Days"), start: t("projectHub.overviewRangeSinceStart") };
  const total = BAR.reduce((n, c) => n + facts.columns[c], 0);

  const readySteps = ADDABLE_PAGES.find((x) => x.id === "steps") ?? null;
  const [adding, setAdding] = useState(false);
  const addStepsPage = async () => {
    if (!readySteps) return;
    setAdding(true);
    const result = await pageActs.create({ pageId: readySteps.id, title: readySteps.title, icon: readySteps.icon, tools: readySteps.tools.map(({ kind }) => ({ kind })) });
    setAdding(false);
    if (result.ok) router.push(href(`/projects/${p.id}?page=${readySteps.id}`));
  };

  const latestMeasure = p.measures.filter((m) => !m.sentBack).at(-1) ?? null;
  // Past running with no number yet, the result says where the project stands ("90-day check opens 5 Jan", "Stopped").
  const stands = !p.reward && !latestMeasure && p.status !== "planning" && p.status !== "running";
  const resultLine = p.reward ? (p.reward.amount !== null ? euros(p.reward.amount, locale) : p.reward.rule === "thanks" ? t("projects.ruleThanks") : p.reward.rule)
    : latestMeasure ? movement(p.baseline, latestMeasure, locale) + (latestMeasure.confirmed ? " · " + verdictWord(latestMeasure.verdict, locale) : "")
    : stands ? nextLine(p, S.day, f, false, t, locale)
    : p.baseline ? (p.baseline.none ? t("projects.noNumberPossible") : fmtNumber(p.baseline.value, locale) + (p.baseline.unit ? " " + p.baseline.unit : ""))
    : "";
  const stepsLine = noSteps ? t("projectHub.overviewNoSteps") : allDone ? t("projectHub.overviewAllDone", { count: facts.columns.done })
    : t("projects.stepsDoneOf", { done: facts.columns.done, total });
  const healthWord = health && { ok: t("projectHub.overviewOnTrack"), attention: t("projectHub.overviewNeedsAttention"), late: t("projectHub.overviewBehind") }[health.tone];
  // The head already names the done-by date; here only what is left of it (DESIGN_RULES §9, one fact once).
  const timeLeft = health?.daysLeft == null ? null : health.daysLeft > 0 ? t("projectHub.overviewDaysLeft", { days: fmt.days(health.daysLeft) })
    : health.daysLeft === 0 ? t("projectHub.overviewDueToday") : t("projectHub.overviewDaysLate", { days: fmt.days(-health.daysLeft) });
  const people = [p.lead, ...p.members].filter(Boolean);
  const addFirst = noSteps && moveKind !== "steps" && rights.addStep && (stepsPage
    ? <Link className={styles.link} href={href(`/projects/${p.id}?page=${stepsPage.id}`)}>{t("projectHub.overviewAddFirstStep")}</Link>
    : readySteps && <button type="button" className={styles.share} disabled={adding} onClick={() => void addStepsPage()}>{t("projectHub.overviewAddStepsPage")}</button>);

  return (
    <section className={styles.pulse} data-name="overview-steps" aria-label={stepsLine}>
      {(healthWord || timeLeft) && <div className={styles.pulseTop}>
        {healthWord && health && <span className={styles.health} data-tone={health.tone}><span className={styles.healthDot} aria-hidden="true" />{healthWord}</span>}
        {timeLeft && <span className={styles.timeLeft} data-late={health && health.daysLeft !== null && health.daysLeft < 0 || undefined}>{timeLeft}</span>}
      </div>}

      {noSteps ? <div className={styles.progressHead}><h3 className={styles.progressLine}>{stepsLine}</h3>{addFirst}</div>
        : <>
          <div className={styles.progressHead}>
            <h3 className={styles.progressLine}>{allDone ? stepsLine : facts.columns.done > 0
              ? <><span className={styles.big}>{facts.columns.done}</span><span className={styles.of}>/{total}</span><span className={styles.ofLabel}>{t("projectHub.overviewDoneUnit")}</span></>
              // Nothing done yet: no "0" (DESIGN_RULES §2); the count of steps, and the bar says where they stand.
              : <><span className={styles.big}>{total}</span><span className={styles.ofLabel}>{t("projectHub.overviewStepsUnit", { count: total })}</span></>}</h3>
            {allDone && boardLink}
          </div>
          {!allDone && <>
            <div className={styles.bar} role="img" aria-label={BAR.filter((c) => facts.columns[c] > 0).map((c) => `${columnLabel[c]} ${facts.columns[c]}`).join(", ")}>
              {BAR.filter((c) => facts.columns[c] > 0).map((c) => <span key={c} className={styles.seg} data-column={c} style={{ flexGrow: facts.columns[c] }} />)}
            </div>
            <ul className={styles.legend}>
              {BAR.filter((c) => facts.columns[c] > 0).map((c) => <li key={c} data-column={c}><span className={styles.dot} data-column={c} aria-hidden="true" />{columnLabel[c]} <strong>{facts.columns[c]}</strong></li>)}
            </ul>
          </>}
        </>}

      <dl className={styles.stats}>
        {/* No baseline, no number and no stage to name: a missing number is not shown (DESIGN_RULES §2); the move card asks for it. */}
        {(p.reward || latestMeasure || stands || p.baseline) && <div className={styles.stat}>
          <dt>{t("projectHub.overviewResult")}</dt>
          <dd className={styles.statValue} data-testid={stands ? "overview-stands" : undefined}>{resultLine}</dd>
        </div>}
        {facts.tiles.doneInRange > 0 && <div className={styles.stat}>
          <dt>{rangeLabel[range]}</dt>
          <dd className={styles.statValue}>{facts.tiles.doneInRange} {t("projectHub.overviewDoneUnit")}</dd>
        </div>}
        <div className={styles.stat}>
          <dt>{t("projects.teamTitle")}</dt>
          <dd className={styles.statValue}>
            <span className={styles.faces} title={people.join(", ")}>{people.slice(0, FACES_SHOWN).map((name, i) => <PersonFace key={name + i} name={name} size="sm" />)}</span>
            <span className={styles.facesCount}>{t("projects.peopleCount", { count: people.length })}</span>
          </dd>
        </div>
      </dl>
    </section>
  );
}
