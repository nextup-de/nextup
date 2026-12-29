"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Fold, PersonFace } from "@/components/ui/elements";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { DEFAULT_OVERVIEW_RANGE, overviewFacts, overviewHealth, parseOverviewRange, type OverviewRange } from "@/features/projects/overview-view";
import type { ProjectPage, ReducedProject, ToolInstance } from "@/features/projects/types";
import { timelineOf } from "@/features/projects/views";
import { pagesOf } from "@/features/projects/pages";
import { useLocale, useT } from "@/i18n/client";
import { BaselinePanel, MeasurePanel, RewardPanel } from "../../ProjectMeasure";
import { NextPanel } from "../../ProjectNext";
import { HowWeWork } from "../../move/HowWeWork";
import { WeeklyUpdate } from "../../move/WeeklyUpdate";
import { useProjectHints } from "../../draft/useProjectHints";
import { HeadSlot } from "../../tools/HeadSlot";
import { NextMove, useNextMove } from "./NextMove";
import { OverviewPulse } from "./OverviewPulse";
import { RangeMenu } from "./RangeMenu";
import styles from "./Overview.module.css";

const LATEST_SHOWN = 4;

/** Share: copies this page's address, and says whether it worked. */
function useCopyLink() {
  const t = useT();
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(window.location.href); setCopied("ok"); } catch { setCopied("failed"); }
  };
  return { copyLink, copyNote: copied && t(copied === "ok" ? "projectHub.overviewLinkCopied" : "projectHub.overviewCopyFailed") };
}

/** The latest few things that happened. */
function Latest({ lines, title }: { lines: ReturnType<typeof timelineOf>; title: string }) {
  const { f } = useWorkspace();
  return (
    <section className={styles.card} data-name="overview-activity" aria-label={title}>
      <h3 className={styles.listTitle}>{title}</h3>
      <ul className={styles.latest}>
        {lines.map((l) => <li key={l.id} className={styles.latestRow}>{l.by ? <PersonFace name={l.by} size="sm" /> : <span className={styles.nobody} aria-hidden="true" />}
          <span className={styles.latestText}><span>{l.by && <b>{l.by} </b>}{l.text}</span><span className={styles.muted}>{f(l.day)}</span></span></li>)}
      </ul>
    </section>
  );
}

/** How the result is measured: baseline, checks and reward, but for the panel the viewer's move already shows. Nothing to show: no fold. */
function ResultFold({ p, showBaseline, moveKind }: { p: ReducedProject; showBaseline: boolean; moveKind: ReturnType<typeof useNextMove> }) {
  const t = useT();
  const { baseHint } = useProjectHints(p);
  const baseline = (p.baseline !== null || showBaseline) && moveKind !== "baseline";
  const checks = (p.doneDay !== null || p.measures.length > 0) && moveKind !== "measure";
  const reward = (p.reward !== null || p.rewardDue) && moveKind !== "reward";
  if (!baseline && !checks && !reward) return null;
  return (
    <Fold name="overview-result" summary={t("projectHub.overviewResultDetails")}>
      {baseline && <BaselinePanel p={p} hint={baseHint} />}
      {checks && <MeasurePanel p={p} />}
      {reward && <RewardPanel p={p} />}
    </Fold>
  );
}

/**
 * A project at a glance (Kevin, 17 Nov 2026: "minimal, with the information that is necessary"). One card answers how the
 * project stands: its health, the steps as one bar, the time left, the result, this range's pace and the team. Beside it what
 * happens next and the latest few things that happened. What only some need (how the result is measured, people and roles,
 * the weekly update, how we work) waits folded below (DESIGN_RULES §9). The viewer's own move stays the one card on top.
 * `team`: the team block, drawn inside the People fold.
 */
export function Overview({ p, page, tool, jiraSynced = false, team }: { p: ReducedProject; page: ProjectPage; tool: ToolInstance; jiraSynced?: boolean; team?: ReactNode }) {
  const { S, href, flag } = useWorkspace();
  const { actorUserId } = useViewer();
  const t = useT();
  const locale = useLocale();
  const { copyLink, copyNote } = useCopyLink();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const range = parseOverviewRange(params.get("range"));
  const viewerOnTeam = actorUserId !== null && (p.leadUserId === actorUserId || p.memberUserIds.includes(actorUserId));
  const facts = overviewFacts(p, { range, day: S.day, viewerOnTeam });
  const health = overviewHealth(p, facts, S.day);
  const lines = new Map(timelineOf(p, locale).map((l) => [l.id, l]));
  const latest = facts.latest.flatMap((e) => lines.get(e.id) ?? []).slice(0, LATEST_SHOWN);

  const setRange = (next: OverviewRange) => {
    const q = new URLSearchParams(params.toString());
    if (next === DEFAULT_OVERVIEW_RANGE) q.delete("range"); else q.set("range", next);
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  const noSteps = p.steps.length === 0;
  const allDone = !noSteps && facts.columns.done > 0 && facts.columns.todo + facts.columns.doing + facts.columns.blocked === 0;
  // The viewer's one move sits in one card at the top (DESIGN_RULES §9); the panel it shows is not drawn again below.
  const moveKind = useNextMove(p);
  const stepsPage = pagesOf(p, { agent: flag("agent") }).find((x) => x.tools.some((tool) => tool.kind === "board" || tool.kind === "list")) ?? null;

  const boardLink = stepsPage && <Link className={styles.link} href={href(`/projects/${p.id}?page=${stepsPage.id}`)}>{t("projectHub.overviewOpenBoard")} →</Link>;
  const showsNext = !noSteps && !allDone;

  return (
    <div className={styles.overview} aria-label={t("projectHub.overviewAriaLabel")}>
      <h2 className="nh-sr">{t("projectHub.overviewTitle")}</h2>
      <p className={styles.status} role="status">{copyNote}</p>
      {/* Paper "Jira pages · new header": the range and Share sit in the page head, right of the title. */}
      {!noSteps && <HeadSlot page={page} tool={tool} place="actions">
        <span className={styles.controls}>
          <RangeMenu value={range} onChange={setRange} />
          <button type="button" className={styles.share} onClick={copyLink}>{t("projectHub.overviewShare")}</button>
        </span>
      </HeadSlot>}
      <NextMove p={p} kind={moveKind} />

      <OverviewPulse p={p} facts={facts} health={health} range={range} moveKind={moveKind} stepsPage={stepsPage} noSteps={noSteps} allDone={allDone} boardLink={boardLink} />

      {(showsNext || latest.length > 0) && <div className={styles.split} data-single={!showsNext || latest.length === 0 || undefined}>
        {showsNext && <div className={styles.card}><NextPanel p={p} bare action={boardLink} /></div>}
        {latest.length > 0 && <Latest lines={latest} title={t(jiraSynced ? "projectHub.overviewLatestFromJira" : "projectHub.overviewLatestActivity")} />}
      </div>}

      <div className={styles.sections}>
        <ResultFold p={p} showBaseline={facts.showBaseline} moveKind={moveKind} />
        <Fold name="overview-team" summary={t("projectHub.overviewPeople")}>{team}</Fold>
        {p.status === "running" && <WeeklyUpdate p={p} folded />}
        <HowWeWork p={p} folded />
      </div>
    </div>
  );
}
