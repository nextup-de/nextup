// Where a page sits in the shell: its section and tab, whether it belongs to Projects, whose side view it is shown in, and which place of
// the bar it lights.
import { ideaHomeOf } from "@/components/workspace/derive";
import type { Look } from "@/components/workspace/types";
import { bringsOwnSideView, hasSideView, sectionTabAt, type ProjectsTabKey } from "@/config/nav";
import { caseIdAt, projectIdAt } from "@/features/projects/sidebar";

type Area = NonNullable<ReturnType<typeof sectionTabAt>>;

export type ShellPlace = {
  /** On a page of a section with several pages: the section and its tab, whose strip hangs under the bar. */
  area: Area | null;
  inProjects: boolean; projectsArea: ProjectsTabKey | null; projectId: string | null;
  /** On an idea's page: where it sits for the person looking, null on any other page. */
  ideaHome: "inbox" | "mine" | null;
  /** The page brings its own side view. */
  ownSide: boolean;
  /** The section whose side view the page is shown in. */
  sideArea: Area | null;
};

// An idea's page sits in the Inbox's side view, its Inbox page the way back (DESIGN_RULES §8). A raiser whose bar has no Inbox finds an
// opened idea under Ideas › Mine instead (derive.ts ideaHomeOf).
const IDEA_AREA = { inbox: { section: "inbox", tab: "inbox" }, mine: { section: "ideas", tab: "mine" } } as const;

export function shellPlace(look: Look, pathname: string): ShellPlace {
  const { tenant, role, serverMode, flag } = look;
  const path = pathname.slice(tenant.prefix.length);
  const projectsOn = flag("projects");
  const area = sectionTabAt(path, { role, serverMode, flag });
  // The Projects area (its tabs and every project's page) sits next to the projects sidebar, which then carries the tabs.
  const projectId = projectsOn ? projectIdAt(path) : null;
  const projectsArea = area?.section === "projects" ? (area.tab as ProjectsTabKey) : null;
  const inProjects = projectsArea !== null || projectId !== null;
  // An idea's page (/cases/<id>, or /idea?id=) is no part of Projects (Kevin and Sam, 16 Nov 2026): it belongs to the Inbox,
  // where ideas are decided, and sits in the Inbox's side view, with the walk through the inbox and its own pages under it
  // (Kevin, 17 Nov 2026: one layout for an open idea, however it was opened; components/inbox/IdeaInboxSide.tsx).
  const onIdea = projectsOn && (caseIdAt(path) !== null || path === "/idea");
  const ideaHome = onIdea ? ideaHomeOf(look) : null;
  // Any other area with several pages lists them in its own side view (AreaFrame); the strip then shows on a phone only.
  // A page that brings its own side view (the raise page) is not wrapped in a second one; its strip is still a phone's alone.
  const sided = area !== null && !inProjects && hasSideView(area.section) ? area : null;
  const ownSide = sided !== null && bringsOwnSideView(path);
  const ideaSide = ideaHome !== null && !inProjects ? IDEA_AREA[ideaHome] : null;
  return { area, inProjects, projectsArea, projectId, ideaHome, ownSide, sideArea: sided && !ownSide ? sided : ideaSide };
}

/** The bar's places that a page lights although it is not under their address. `hasProgress`: the bar has a Progress place (members). */
export function litPlaces({ area, ideaHome }: ShellPlace, path: string, hasProgress: boolean): Set<string> {
  const lit = new Set<string>();
  // Without projects a case opens from the Overview, so its page counts as the Overview. With projects it counts as the Inbox.
  if (path === "/overview" || (ideaHome === null && (path === "/idea" || path.startsWith("/cases/")))) lit.add("/overview").add("/projects");
  if (area?.section === "projects") lit.add("/projects");
  if (area?.section === "inbox" || ideaHome === "inbox") lit.add("/inbox");
  if (area?.section === "ideas" && !(hasProgress && area.tab === "mine")) lit.add("/raise");
  // With a Progress place (members), my ideas and their pages light Progress, not Raise.
  if (ideaHome === "mine") lit.add(hasProgress ? "/ideas" : "/raise");
  return lit;
}
