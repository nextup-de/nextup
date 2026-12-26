"use client";
// The Projects sidebar (Paper page "Projects page", frames C1-C6 and D1-D2). On top the area's pages
// (Overview, Decisions, Collaboration, Progress). Below them two layers. Layer 1 lists your projects (a ring
// that fills as the project moves along); an orange dot says it is late. Projects only: ideas live in the Ideas
// tab (Kevin and Sam, 16 Nov 2026). Pick one and layer 2 takes its place: a way back, its title and status, and its
// pages - a project's six - plus the pages its people added. An idea's own pages sit in the Inbox's side view
// (components/inbox/InboxWalk.tsx, Kevin 17 Nov 2026). Everyone
// added who is not only a viewer may add pages (page, checklist, table, link), drag any page to a new
// place, and rename, re-icon or delete the added ones. The added pages are a stand-in (projectPagesPreview.ts).
import Link from "next/link";
import { useState } from "react";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { sectionTabsFor, type ProjectsTabKey } from "@/config/nav";
import { visibleProjectsFor } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { idViewerOf } from "@/components/workspace/viewer";
import { ProjectPages } from "./ProjectPages";
import { SidebarList } from "./SidebarList";
import { Svg } from "@/components/team-pages/PageGlyph";
import { AreaIcon } from "./sidebarIcons";
import s from "./ProjectsSidebar.module.css";


export function ProjectsSidebar({ area, projectId, onHide }: { area: ProjectsTabKey | null; projectId: string | null; onHide: () => void }) {
  const viewer = useViewer();
  const { role } = viewer;
  const { S, demo, href, serverMode } = useWorkspace();
  const t = useT();
  const [query, setQuery] = useState("");
  // Layer 2 shows while a project is open; "‹ back" (or a search) goes back to layer 1 without leaving the page.
  const openId = projectId;
  const [listFor, setListFor] = useState<string | null>(null); // what was open when the list was asked for
  const listOpen = openId !== null && listFor === openId;
  const projects = visibleProjectsFor(S, idViewerOf(viewer), demo);
  const project = projectId ? projects.find((p) => p.id === projectId) ?? null : null;
  const layer2 = !listOpen && !query && project;
  const nav = sectionTabsFor("projects", { role, serverMode });

  return (
    <div className={s.sb}>
      <div className={s.top}>
        <div className={s.search}>
          <Svg size={14}><circle cx="6.2" cy="6.2" r="4.2" /><path d="M9.3 9.3L12 12" /></Svg>
          <input className={s.searchInput} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("projects.sbSearch")} aria-label={t("projects.sbSearch")} />
        </div>
        <button type="button" className={s.iconBtn} onClick={onHide} title={t("projects.sbHide")} aria-label={t("projects.sbHide")}>
          <Svg size={16}><rect x="2" y="3" width="12" height="10" rx="2" /><path d="M6 3V13" /></Svg>
        </button>
      </div>

      <nav className={s.area} aria-label={t("projects.sbLabel")}>
        {nav.map((n) => (
          <Link key={n.key} href={href(n.href)} className={s.row} aria-current={!openId && area === n.key ? "page" : undefined}>
            <span className={s.slot}><AreaIcon k={n.key} /></span>
            <span className={s.label}>{t(n.labelKey)}</span>
          </Link>
        ))}
      </nav>

      <div className={s.lower}>
        {layer2 && project ? (
          <ProjectPages p={project} onBack={() => setListFor(project.id)} />
        ) : (
          <SidebarList projects={projects} query={query} openId={openId} />
        )}
      </div>
    </div>
  );
}
