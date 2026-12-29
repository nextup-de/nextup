"use client";
// The chrome for every role: the logo, two or three
// places (NAV_SIMPLE[role], flagged ones while on), and a profile button. Search expands into the navigation pill.
// Holds the overlays too (input sheet, toast, a demo's tools) so every action still works.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ProjectsFrame } from "@/components/projects/ProjectsFrame";
import { useLook, useShell, useShellState } from "@/components/workspace/contexts";
import { SITE } from "@/config/site";
import type { NoticeView } from "@/features/notify/notices";
import { AreaFrame } from "./AreaFrame";
import { Ground } from "./Ground";
import { InputSheet } from "./InputSheet";
import { MainNav } from "./MainNav";
import { NavSearch } from "./NavSearch";
import { NoticeBell } from "./NoticeBell";
import { ProfileMenu } from "./ProfileMenu";
import { SectionTabs } from "./SectionTabs";
import { shellPlace } from "./shellPlace";
import styles from "./SimpleShell.module.css";

/** `notices`: the viewer's in-app notices for the bell, loaded by the layout; absent without a database (a demo company stores none).
 *  `tools`: what a demo lays over the page (its dev panel). */
export function SimpleShell({ children, notices, tools }: { children: React.ReactNode; notices?: NoticeView[]; tools?: React.ReactNode }) {
  const look = useLook();
  const { tenant } = look;
  const { setPop } = useShell();
  const { pop, sheetOpen, toast } = useShellState();
  const place = shellPlace(look, usePathname());
  const { area, inProjects, projectsArea, projectId, sideArea, ownSide } = place;

  return (
    <div className={styles.root}>
      <Ground />
      <header className={styles.bar}>
        {/* The blue wordmark carries the name; the company only shows on hover (the mockup keeps the bar to three things). */}
        <Link href={tenant.prefix + "/raise"} className={styles.brand} title={tenant.name} onClick={() => setPop(null)}>
          {/* The wordmark's shape as a mask, painted in the colour the dev panel picks (blue, blue + black, black). */}
          <span className={styles.logo} role="img" aria-label={SITE.name} />
        </Link>

        <NavSearch>{(searchOpen) => <MainNav place={place} hidden={searchOpen} />}</NavSearch>

        <div className={styles.right}>
          {notices && <NoticeBell notices={notices} />}
          <ProfileMenu />
        </div>
      </header>
      {area && !inProjects && <SectionTabs section={area.section} active={area.tab} side={sideArea !== null || ownSide} />}

      <main className={styles.content}>
        <div className={styles.contentInner}>
          {inProjects ? <ProjectsFrame area={projectsArea} projectId={projectId}
              tabs={projectsArea && <SectionTabs section="projects" active={projectsArea} />}>{children}</ProjectsFrame>
            : sideArea ? <AreaFrame section={sideArea.section} active={sideArea.tab}>{children}</AreaFrame>
            : children}
        </div>
      </main>

      {pop && <div className={styles.backdrop} onClick={() => setPop(null)} />}
      {sheetOpen && <InputSheet />}
      {toast && <div className={styles.toast} role="status">{toast}</div>}
      {tools}
    </div>
  );
}
