"use client";
import { useRef } from "react";
import Link from "next/link";
import { useWorkspace } from "@/components/workspace/contexts";
import { PersonFace } from "@/components/ui/elements";
import { projectLabel } from "@/features/projects/selectors";
import type { ReducedProject } from "@/features/projects/types";
import type { JiraRow } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { useDismiss } from "./head/useDismiss";
import { DueBadge, VerdictChip } from "./parts";
import { ToolChips } from "./ToolChips";
import styles from "./Projects.module.css";
import { ideaPath } from "@/features/ideas/page-path";

/** The details behind the (i): asked for, not on the page. Closes on Escape and on a click outside. */
export function ProjectInfo({ p, jira }: { p: ReducedProject; jira: JiraRow }) {
  const { S, href, f } = useWorkspace();
  const t = useT();
  const box = useRef<HTMLDetailsElement>(null);
  useDismiss(box);
  const sourceOf = (id: string) => {
    const c = S.cases.find((x) => x.id === id);
    if (c) return { title: c.title, to: href(ideaPath(id)) };
    const i = S.ideas.find((x) => x.id === id);
    return i ? { title: i.title, to: href("/ideas?id=" + id) } : { title: id, to: null };
  };
  const team = [p.lead, ...p.members];
  return (
    <details ref={box} className={styles.info}>
      <summary className={styles.infoBtn} aria-label={t("projects.about")} title={t("projects.about")}>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><circle cx="9" cy="9" r="7.3" /><path d="M9 8v4.6" strokeLinecap="round" /><circle cx="9" cy="5.6" r=".5" fill="currentColor" /></svg>
      </summary>
      <div className={styles.infoPop} role="dialog" aria-label={t("projects.about")}>
        <dl className={styles.infoList}>
          <dt>{t("projects.aboutStatus")}</dt>
          <dd className={styles.infoStatus}>
            <span><span className={styles.code}>{projectLabel(p)}</span> · {t(("projects.status_" + p.status) as "projects.status_planning")}</span>
            <VerdictChip verdict={p.verdict} /><DueBadge p={p} />
          </dd>
          <dt>{t("projects.heroFrom")}</dt>
          <dd>
            {p.sources.map((id, k) => {
              const src = sourceOf(id);
              return <span key={id}>{k > 0 && ", "}{src.to ? <Link href={src.to} className={styles.link}>{src.title}</Link> : src.title}</span>;
            })}
          </dd>
          {/* As they posted: a handle stays a handle. */}
          <dt>{t("projects.aboutRaised")}</dt>
          <dd>{p.authors.join(", ")}</dd>
          <dt>{t("projects.aboutOpened")}</dt>
          <dd>{t("projects.aboutOpenedOn", { day: f(p.openedDay), name: p.openedBy })}</dd>
          <dt>{t("projects.tab_team")}</dt>
          <dd className={styles.infoTeam}>
            <span className={styles.faceStack}>{team.slice(0, 5).map((n) => <PersonFace key={n} name={n} size="sm" />)}</span>
            <span>{t("projects.facesLabel", { lead: p.lead })}{p.members.length ? " · " + t("projects.onTheTeam", { count: p.members.length + 1 }) : ""}</span>
          </dd>
        </dl>
        <ToolChips p={p} jira={jira} />
      </div>
    </details>
  );
}
