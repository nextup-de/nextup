"use client";
// Layer 1 of the Projects sidebar: your projects, a ring for how far each has come and a dot when it is late.
import Link from "next/link";
import { useWorkspace } from "@/components/workspace/contexts";
import { ringOf, sidebarProjects } from "@/features/projects/sidebar";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { Glide } from "./Glide";
import { Svg } from "@/components/team-pages/PageGlyph";
import { RingMark } from "./sidebarIcons";
import s from "./ProjectsSidebar.module.css";

const MAX_ROWS = 8; // layer 1 shows this many projects; "All n projects" opens the rest

export function SidebarList({ projects, query, openId }: { projects: ReducedProject[]; query: string; openId: string | null }) {
  const { href } = useWorkspace();
  const t = useT();
  const rows = sidebarProjects(projects, query);
  return (
    <div className={s.layer}>
      <div className={s.block}>
        <span className={s.group}>{t("projects.sbProjects")}</span>
        {rows.slice(0, query ? undefined : MAX_ROWS).map((p) => (
          <Link key={p.id} href={href("/projects/" + p.id)} className={s.row} data-project aria-current={p.id === openId ? "page" : undefined}>
            <span className={s.slot}><RingMark ring={ringOf(p.status)} /></span>
            <Glide text={p.title} />
            <EndDot late={p.overdue} />
            <span className={s.chev} aria-hidden="true"><Svg size={14}><path d="M5.4 3.2L9.2 7L5.4 10.8" /></Svg></span>
          </Link>
        ))}
        {!rows.length && <span className={s.empty}>{query ? t("projects.sbNoMatches") : t("projects.sbNone")}</span>}
        {!query && projects.length > 0 && (
          <Link href={href("/projects")} className={s.row} data-quiet>
            <span className={s.slot}><Svg size={12} fill><circle cx="2.4" cy="6" r="1.1" /><circle cx="6" cy="6" r="1.1" /><circle cx="9.6" cy="6" r="1.1" /></Svg></span>
            <span className={s.label}>{t("projects.sbAll", { count: projects.length })}</span>
          </Link>
        )}
      </div>
    </div>
  );
}

/** The dot at a row's end: orange when late. */
function EndDot({ late }: { late: boolean }) {
  const t = useT();
  if (!late) return null;
  const label = t("projects.sbLateHint");
  return <span className={s.late} data-tone="late" title={label} aria-label={label} />;
}
