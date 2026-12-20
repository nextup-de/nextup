"use client";
// What the collaboration page draws, worked out on each render from the demo state and the page's own
// state (useCollaboration): the project window, the people window, the picks, and the map.
import type { DemoContext } from "@/components/dashboard/DemoProvider";
import { Pill } from "@/components/dashboard/shared/primitives";
import { DeptChip } from "@/components/ui/elements";
import type { Initiative, OrgPerson } from "@/features/demo/types";
import { coworkersOf, namedMembers, projectsOf } from "@/features/org";
import { asInitiatives, visibleProjectsFor } from "@/features/projects/views";
import { idViewerOf } from "@/components/projects/parts";
import type { T } from "@/i18n";
import { mapOf } from "./collabMap";
import { PEOPLE_PAGE, PROJECT_PAGE, STATUS_ORDER, isNamed, waitDays, whyOf, type PeopleScope } from "./collaboration";
import type { CollabState } from "./useCollaboration";

export type CollabModel = ReturnType<typeof collabModel>;
type Row = { name: string; role: string; dept: string; right: React.ReactNode; click: boolean };

export function collabModel(ctx: DemoContext, t: T, s: CollabState) {
  const { D, deptName } = ctx;
  const { sel, setSel, pq, pSort, pFilter, pPage, setPPage, setHPage } = s;
  const pSize = PROJECT_PAGE, hSize = PEOPLE_PAGE;

  // With projects on, the project window lists the real projects (features/projects), not the
  // made-up initiatives of the seed; stopped ones wait nowhere and are left out.
  const projectMode = ctx.flag("projects");
  const initiatives: Initiative[] = projectMode
    ? asInitiatives(visibleProjectsFor(ctx.S, idViewerOf(ctx), ctx.demo),
      (name) => ctx.seed.people.find((x) => x.name === name)?.dept ?? null, deptName, (p) => whyOf(ctx.S, p))
    : D.initiatives;

  const byName = new Map(D.people.map((p) => [p.name, p]));
  // A member who has no org row (a name the seed forgot) still gets a card: role from the initiative.
  const personOf = (name: string): OrgPerson | null => {
    const p = byName.get(name);
    if (p) return p;
    const m = initiatives.flatMap((t) => t.members).find((x) => x.name === name);
    return m ? { name, role: m.role, dept: "", reportsTo: null } : null;
  };

  const st = sel.kind === "project" ? initiatives.find((t) => t.id === sel.id) ?? null : null;
  const sp = sel.kind === "person" ? personOf(sel.name) : null;

  // ── project window: scope + search + filter + sort, then pages ───────────────────────────
  const pToks = pq.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const pHay = (t: Initiative) => [t.name, t.why, t.status, ...t.depts.map(deptName), ...t.members.map((m) => m.name + " " + m.role), t.stuckOn?.name ?? ""].join(" ").toLowerCase();
  const pSearched = initiatives.filter((t) => pToks.every((k) => pHay(t).includes(k)));
  const pPool = pSearched.filter((t) => pFilter === "All" || (pFilter === "Stuck" ? !!t.stuckOn : t.status === pFilter));
  const pSorted = [...pPool].sort((a, b) =>
    pSort === "wait" ? waitDays(b) - waitDays(a) || STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)
      : pSort === "status" ? STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.name.localeCompare(b.name)
        : pSort === "people" ? b.people - a.people || a.name.localeCompare(b.name)
          : a.name.localeCompare(b.name));
  const pPages = Math.max(1, Math.ceil(pSorted.length / pSize)), pCur = Math.min(pPage, pPages - 1);
  const pRows = pSorted.slice(pCur * pSize, pCur * pSize + pSize);

  // ── people window ─────────────────────────────────────────────────────────────────────────
  const spProjects = sp ? projectsOf(initiatives, sp.name) : [];
  const spCoworkers = sp ? coworkersOf(initiatives, sp.name) : [];
  // Projects waiting on this person - whether or not they are a member (the CFO is not "on" the spend project).
  const stuckHere = sp ? initiatives.filter((t) => t.stuckOn?.name === sp.name) : [];
  const spWaiting = stuckHere.filter((t) => !spProjects.includes(t));
  const stMembers = st ? namedMembers(st) : [];
  const stuck = st?.stuckOn ?? null;
  const people = peopleWindow(ctx, t, s, { st, sp, stuck, spCoworkers, byName, personOf });

  const paging = (cur: number, pages: number, from: number, to: number, total: number, go: (p: number) => void) => ({
    line: t("dashboard.collabPager", { from, to, total }),
    prevLabel: t("dashboard.collabPrevPage"),
    nextLabel: t("dashboard.collabNextPage"),
    onPrev: cur > 0 ? () => go(cur - 1) : undefined,
    onNext: cur < pages - 1 ? () => go(cur + 1) : undefined,
  });

  // Clicking the selected thing again closes it.
  const pickProject = (id: string) => {
    if (st?.id === id) { setSel({ kind: "none" }); return; }
    setSel({ kind: "project", id });
    const i = pSorted.findIndex((t) => t.id === id);
    if (i >= 0) setPPage(Math.floor(i / pSize));
    setHPage(0);
  };
  const pickPerson = (name: string) => {
    if (!isNamed(name)) return;
    if (sp?.name === name) { setSel({ kind: "none" }); return; }
    setSel({ kind: "person", name });
    setHPage(0);
  };

  const map = mapOf(ctx, t, s, { st, sp, stuck, stMembers, spProjects, spCoworkers, spWaiting, stuckHere, personOf, pickProject, pickPerson });
  const emptyProjects = initiatives.length === 0;
  const reportsCount = sp ? D.people.filter((p) => p.reportsTo === sp.name).length : 0;

  return {
    projectMode, initiatives, st, sp, stMembers, stuck, spProjects, stuckHere, emptyProjects, reportsCount,
    pSize, hSize, pSorted, pPages, pCur, pRows, ...people, ...map, paging, pickProject, pickPerson,
  };
}

// The people window: the people linked to the pick, or everyone; then search, filter, sort and pages.
function peopleWindow(ctx: DemoContext, t: T, s: CollabState, x: {
  st: Initiative | null; sp: OrgPerson | null; stuck: Initiative["stuckOn"] | null; spCoworkers: ReturnType<typeof coworkersOf>;
  byName: Map<string, OrgPerson>; personOf: (name: string) => OrgPerson | null;
}) {
  const { D, deptName } = ctx;
  const { hq, hSort, hDept, hScope, hPage } = s;
  const { st, sp, stuck, spCoworkers, byName, personOf } = x;
  const hSize = PEOPLE_PAGE;
  const linkedRows: Row[] = st
    ? [
      ...st.members.map((m) => ({ name: m.name, role: m.role, dept: byName.get(m.name)?.dept ?? "", click: isNamed(m.name), right: stuck?.name === m.name ? <Pill tone="accent">{t("dashboard.collabWaitingHere")}</Pill> : m.role })),
      ...(stuck && !st.members.some((m) => m.name === stuck.name) ? [{ name: stuck.name, role: personOf(stuck.name)?.role ?? "", dept: personOf(stuck.name)?.dept ?? "", click: true, right: <Pill tone="accent">{t("dashboard.collabWaitingOnThem")}</Pill> }] : []),
    ]
    : sp
      ? spCoworkers.map((c) => ({ name: c.name, role: personOf(c.name)?.role ?? "", dept: personOf(c.name)?.dept ?? "", click: true, right: c.shared.length === 1 ? c.shared[0].name : t("dashboard.collabNProjects", { count: c.shared.length }) }))
      : [];
  const onIt = new Set(linkedRows.map((r) => r.name));
  const allRows: Row[] = D.people.map((p) => ({
    name: p.name, role: p.role, dept: p.dept, click: true,
    right: stuck?.name === p.name ? <Pill tone="accent">{t("dashboard.collabWaitingHere")}</Pill> : onIt.has(p.name) ? <Pill tone="soft">{st ? t("dashboard.collabOnIt") : t("dashboard.collabWorksWith")}</Pill> : p.dept ? <DeptChip name={deptName(p.dept)} /> : "",
  }));
  const scope: PeopleScope = st || sp ? hScope : "all";
  const hBase = scope === "linked" ? linkedRows : allRows;
  const hToks = hq.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hSearched = hBase.filter((r) => hToks.every((k) => (r.name + " " + r.role + " " + deptName(r.dept)).toLowerCase().includes(k)));
  const hPool = hSearched.filter((r) => hDept === "All" || r.dept === hDept);
  const hSorted = [...hPool].sort((a, b) =>
    hSort === "dept" ? deptName(a.dept).localeCompare(deptName(b.dept)) || a.name.localeCompare(b.name)
      : hSort === "role" ? a.role.localeCompare(b.role) || a.name.localeCompare(b.name)
        : a.name.localeCompare(b.name));
  const hPages = Math.max(1, Math.ceil(hSorted.length / hSize)), hCur = Math.min(hPage, hPages - 1);
  const hRows = hSorted.slice(hCur * hSize, hCur * hSize + hSize);
  const deptsInList = [...new Set(hSearched.map((r) => r.dept).filter(Boolean))].sort((a, b) => deptName(a).localeCompare(deptName(b)));
  return { scope, hBase, hSorted, hPages, hCur, hRows, deptsInList };
}
