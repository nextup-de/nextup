"use client";
// The Overview's one card on how the project stands (Overview): its health, the steps as one bar, the time left, the result,
// this range's pace and the team. The words are pulseWords.ts.
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PersonFace } from "@/components/ui/elements";
import { useWorkspace } from "@/components/workspace/contexts";
import type { OverviewHealth, OverviewRange, overviewFacts } from "@/features/projects/overview-view";
import type { ProjectPage, ReducedProject, StepColumn } from "@/features/projects/types";
import { ADDABLE_PAGES } from "@/features/projects/pages";
import { useRights } from "../../parts";
import { usePageActs } from "../../page/usePageActs";
import { useFormat, useLocale, useT } from "@/i18n/client";
import type { MoveKind } from "./NextMove";
import { healthWordOf, resultOf, stepsLineOf, timeLeftOf } from "./pulseWords";
import styles from "./Overview.module.css";

type Facts = ReturnType<typeof overviewFacts>;
type Health = OverviewHealth | null;

/** The bar's order: what is done first, then what moves, what is stuck, and what has not started. */
const BAR: StepColumn[] = ["done", "doing", "blocked", "todo"];
const COLUMN_LABEL = {
  todo: "projectHub.overviewToDo", doing: "projectHub.overviewDoing", blocked: "projectHub.overviewBlocked", done: "projectHub.overviewDone",
} as const;
const RANGE_LABEL = {
  "7d": "projectHub.overviewRange7Days", "14d": "projectHub.overviewRange14Days", "30d": "projectHub.overviewRange30Days",
  start: "projectHub.overviewRangeSinceStart",
} as const;
const FACES_SHOWN = 4;
const STEPS_PAGE = ADDABLE_PAGES.find((x) => x.id === "steps") ?? null;

export function OverviewPulse({ p, facts, health, range, moveKind, stepsPage, noSteps, allDone, boardLink }: {
  p: ReducedProject; facts: Facts; health: Health; range: OverviewRange;
  moveKind: MoveKind | null; stepsPage: ProjectPage | null; noSteps: boolean; allDone: boolean; boardLink: ReactNode;
}) {
  const { href } = useWorkspace();
  const rights = useRights(p);
  const newPage = useAddStepsPage(p);
  const t = useT();
  const total = BAR.reduce((n, c) => n + facts.columns[c], 0);
  const stepsLine = stepsLineOf(facts.columns, total, noSteps, allDone, t);
  const mayAddFirst = noSteps && moveKind !== "steps" && rights.addStep;

  return (
    <section className={styles.pulse} data-name="overview-steps" aria-label={stepsLine}>
      <PulseHealth health={health} />
      {noSteps ? (
        <div className={styles.progressHead}>
          <h3 className={styles.progressLine}>{stepsLine}</h3>
          {mayAddFirst && stepsPage && (
            <Link className={styles.link} href={href(`/projects/${p.id}?page=${stepsPage.id}`)}>{t("projectHub.overviewAddFirstStep")}</Link>
          )}
          {mayAddFirst && !stepsPage && STEPS_PAGE && (
            <button type="button" className={styles.share} disabled={newPage.adding} onClick={() => void newPage.add()}>
              {t("projectHub.overviewAddStepsPage")}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className={styles.progressHead}>
            <h3 className={styles.progressLine}>{allDone ? stepsLine : <StepsCount done={facts.columns.done} total={total} />}</h3>
            {allDone && boardLink}
          </div>
          {!allDone && <StepsBar columns={facts.columns} />}
        </>
      )}
      <PulseStats p={p} doneInRange={facts.tiles.doneInRange} range={range} />
    </section>
  );
}

/** Adds the project's steps page and opens it. */
function useAddStepsPage(p: ReducedProject) {
  const { href } = useWorkspace();
  const pageActs = usePageActs(p);
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const add = async () => {
    if (!STEPS_PAGE) return;
    const { id, title, icon, tools } = STEPS_PAGE;
    setAdding(true);
    const result = await pageActs.create({ pageId: id, title, icon, tools: tools.map(({ kind }) => ({ kind })) });
    setAdding(false);
    if (result.ok) router.push(href(`/projects/${p.id}?page=${id}`));
  };
  return { adding, add };
}

function PulseHealth({ health }: { health: Health }) {
  const t = useT();
  const fmt = useFormat();
  if (!health) return null;
  const timeLeft = timeLeftOf(health.daysLeft, t, fmt);
  return (
    <div className={styles.pulseTop}>
      <span className={styles.health} data-tone={health.tone}><span className={styles.healthDot} aria-hidden="true" />{healthWordOf(health.tone, t)}</span>
      {timeLeft && <span className={styles.timeLeft} data-late={(health.daysLeft !== null && health.daysLeft < 0) || undefined}>{timeLeft}</span>}
    </div>
  );
}

/** Nothing done yet: no "0" (DESIGN_RULES §2); the count of steps, and the bar says where they stand. */
function StepsCount({ done, total }: { done: number; total: number }) {
  const t = useT();
  if (done === 0) return (
    <>
      <span className={styles.big}>{total}</span>
      <span className={styles.ofLabel}>{t("projectHub.overviewStepsUnit", { count: total })}</span>
    </>
  );
  return (
    <>
      <span className={styles.big}>{done}</span><span className={styles.of}>/{total}</span>
      <span className={styles.ofLabel}>{t("projectHub.overviewDoneUnit")}</span>
    </>
  );
}

function StepsBar({ columns }: { columns: Facts["columns"] }) {
  const t = useT();
  const shown = BAR.filter((c) => columns[c] > 0);
  return (
    <>
      <div className={styles.bar} role="img" aria-label={shown.map((c) => `${t(COLUMN_LABEL[c])} ${columns[c]}`).join(", ")}>
        {shown.map((c) => <span key={c} className={styles.seg} data-column={c} style={{ flexGrow: columns[c] }} />)}
      </div>
      <ul className={styles.legend}>
        {shown.map((c) => (
          <li key={c} data-column={c}><span className={styles.dot} data-column={c} aria-hidden="true" />{t(COLUMN_LABEL[c])} <strong>{columns[c]}</strong></li>
        ))}
      </ul>
    </>
  );
}

function PulseStats({ p, doneInRange, range }: { p: ReducedProject; doneInRange: number; range: OverviewRange }) {
  const { S, f } = useWorkspace();
  const t = useT();
  const locale = useLocale();
  // No baseline, no number and no stage to name: a missing number is not shown (DESIGN_RULES §2); the move card asks for it.
  const result = resultOf(p, { t, locale, day: S.day, f });
  const people = [p.lead, ...p.members].filter(Boolean);
  return (
    <dl className={styles.stats}>
      {result && (
        <div className={styles.stat}>
          <dt>{t("projectHub.overviewResult")}</dt>
          <dd className={styles.statValue} data-testid={result.stands ? "overview-stands" : undefined}>{result.line}</dd>
        </div>
      )}
      {doneInRange > 0 && (
        <div className={styles.stat}>
          <dt>{t(RANGE_LABEL[range])}</dt>
          <dd className={styles.statValue}>{doneInRange} {t("projectHub.overviewDoneUnit")}</dd>
        </div>
      )}
      <div className={styles.stat}>
        <dt>{t("projects.teamTitle")}</dt>
        <dd className={styles.statValue}>
          <span className={styles.faces} title={people.join(", ")}>
            {people.slice(0, FACES_SHOWN).map((name, i) => <PersonFace key={name + i} name={name} size="sm" />)}
          </span>
          <span className={styles.facesCount}>{t("projects.peopleCount", { count: people.length })}</span>
        </dd>
      </div>
    </dl>
  );
}
