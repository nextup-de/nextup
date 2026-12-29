"use client";
// The map of the collaboration page, worked out on each render: who is lit, the lines between them, the
// org tree laid out in pixels, and the satellites of the mind map around the pick.
import type { Look } from "@/components/workspace/types";
import type { Initiative, OrgPerson } from "@/features/company/types";
import { chainEdges, type coworkersOf, layoutTree, namedMembers, pairs, visiblePeople } from "@/features/org";
import type { T } from "@/i18n";
import { ACCENT, AWAITING, TPX, TPY, TX, TY, edgeLook, wrap2 } from "./collaboration";
import type { CollabState } from "./useCollaboration";

type Satellite = { key: string; label: string; sub: string; stroke: string; dash: string; kind: "person" | "project"; hot: boolean; tag?: string; onClick: () => void };

type Picked = {
  st: Initiative | null; sp: OrgPerson | null; stuck: Initiative["stuckOn"] | null; stMembers: ReturnType<typeof namedMembers>;
  spProjects: Initiative[]; spCoworkers: ReturnType<typeof coworkersOf>; spWaiting: Initiative[]; stuckHere: Initiative[];
  personOf: (name: string) => OrgPerson | null; pickProject: (id: string) => void; pickPerson: (name: string) => void;
};
type Lit = { litNames: Set<string>; treeLines: { a: string; b: string; stroke: string; dash: string }[]; stuckAt: Map<string, string> };

/** The line to somebody a project waits for. */
const WAITS = { stroke: ACCENT, dash: "4 5" };

/** A picked project: its people, the lines between them and to whoever it waits for. */
function litByProject(st: Initiative, { stuck, stMembers }: Picked): Lit {
  const names = stMembers.map((m) => m.name);
  const treeLines = pairs(names).map(([a, b]) => ({ a, b, ...edgeLook(st.status) }));
  if (!stuck) return { litNames: new Set(names), treeLines, stuckAt: new Map() };
  for (const a of names) if (a !== stuck.name) treeLines.push({ a, b: stuck.name, ...WAITS });
  return { litNames: new Set([...names, stuck.name]), treeLines, stuckAt: new Map([[stuck.name, st.stage]]) };
}

/** A picked person: who they work with, and the projects that wait for them. */
function litByPerson(sp: OrgPerson, { spCoworkers, spWaiting, stuckHere }: Picked): Lit {
  const waiting = spWaiting.flatMap((pr) => namedMembers(pr).map((m) => m.name));
  return {
    litNames: new Set([sp.name, ...spCoworkers.map((c) => c.name), ...waiting]),
    treeLines: [
      ...spCoworkers.map((c) => ({ a: sp.name, b: c.name, ...edgeLook(c.shared[0].status) })),
      ...waiting.map((a) => ({ a, b: sp.name, ...WAITS })),
    ],
    stuckAt: new Map(stuckHere.map((pr) => [sp.name, pr.stage])),
  };
}

/** The mind map around a project: its people, and whoever it waits for. */
function aroundProject(st: Initiative, t: T, { stuck, stMembers, personOf, pickPerson }: Picked) {
  const person = (name: string, sub: string, look: { stroke: string; dash: string }): Satellite => {
    const hot = stuck?.name === name;
    return { key: name, label: name, sub, ...look, kind: "person", hot, tag: hot ? st.stage : undefined, onClick: () => pickPerson(name) };
  };
  const sats = stMembers.map((m) => person(m.name, m.role, edgeLook(st.status)));
  if (stuck && !stMembers.some((m) => m.name === stuck.name)) sats.push(person(stuck.name, personOf(stuck.name)?.role ?? "", WAITS));
  const centreSub = stMembers.length ? t("dashboard.collabNPeople", { n: stMembers.length }) : t("dashboard.collabNobodyAssigned");
  return { sats, centre: wrap2(st.name), centreR: 44, centreSub };
}

/** The mind map around a person: their projects, and those that wait for them. */
function aroundPerson(sp: OrgPerson, t: T, { spProjects, spWaiting, pickProject }: Picked) {
  const project = (pr: Initiative, look: { stroke: string; dash: string }, tag: string | undefined): Satellite =>
    ({ key: pr.id, label: pr.name, sub: pr.stage, ...look, kind: "project", hot: tag !== undefined, tag, onClick: () => pickProject(pr.id) });
  const sats = [
    ...spProjects.map((pr) => project(pr, edgeLook(pr.status), pr.stuckOn?.name === sp.name ? t("dashboard.collabStuckHere") : undefined)),
    ...spWaiting.map((pr) => project(pr, WAITS, t("dashboard.collabWaitingOnThem"))),
  ];
  return { sats, centre: [sp.name], centreR: 30, centreSub: sp.role };
}

export function mapOf(look: Look, t: T, s: CollabState, x: Picked) {
  const { D } = look;
  const { treeMode, collapsed, setCollapsed, fit, setFit, canvas: { fitBox } } = s;
  const { st, sp, spCoworkers, stuckHere } = x;
  const { litNames, treeLines, stuckAt }: Lit = st ? litByProject(st, x) : sp ? litByPerson(sp, x) : { litNames: new Set(), treeLines: [], stuckAt: new Map() };

  const shown = visiblePeople(D.people, collapsed, [...litNames]);
  const tree = layoutTree(shown.people);
  const tw = tree.cols * TX + TPX * 2, th = tree.rows * TY + TPY * 2 - 10;
  const px = (x: number) => TPX + x * TX + TX / 2, py = (y: number) => TPY + y * TY;
  const pos = new Map(tree.nodes.map((n) => [n.person.name, { x: px(n.x), y: py(n.y) }]));
  const fitAll = () => fitBox(0, 0, tw, th, 1.6);
  const treeKey = shown.people.map((p) => p.name).join("|");
  if (treeKey !== fit.key) setFit({ key: treeKey, w: tw, h: th, topX: px(tree.nodes.find((n) => n.depth === 0)?.x ?? 0) });
  const fitSelection = () => {
    const pts = [...litNames].map((n) => pos.get(n)).filter((q): q is { x: number; y: number } => !!q);
    if (!pts.length) return fitAll();
    const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
    fitBox(Math.min(...xs) - 60, Math.min(...ys) - 50, Math.max(...xs) + 60, Math.max(...ys) + 50, 1.8);
  };
  const toggleFold = (name: string) => setCollapsed((c) => { const n = new Set(c); if (n.has(name)) n.delete(name); else n.add(name); return n; });
  const hasReports = new Set(D.people.map((p) => p.reportsTo).filter((n): n is string => !!n));
  // "Via the org chart": light up the reporting lines that join the people up instead of drawing
  // new ones - the chain of command the project runs through, and where on it the wait sits.
  const chain = treeMode === "chain" ? chainEdges(D.people, [...litNames]) : new Set<string>();
  const chainLook = st ? edgeLook(st.status) : edgeLook(stuckHere.length ? AWAITING : spCoworkers[0]?.shared[0].status ?? "Building");

  const mind = st ? aroundProject(st, t, x) : sp ? aroundPerson(sp, t, x) : { sats: [] as Satellite[], centre: ["—"], centreR: 44, centreSub: "" };

  return { litNames, treeLines, stuckAt, shown, tree, pos, fitAll, fitSelection, toggleFold, hasReports, chain, chainLook, ...mind };
}
