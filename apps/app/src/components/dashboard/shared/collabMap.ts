"use client";
// The map of the collaboration page, worked out on each render: who is lit, the lines between them, the
// org tree laid out in pixels, and the satellites of the mind map around the pick.
import type { DemoContext } from "@/components/dashboard/DemoProvider";
import type { Initiative, OrgPerson } from "@/features/demo/types";
import { chainEdges, type coworkersOf, layoutTree, namedMembers, pairs, visiblePeople } from "@/features/org";
import type { T } from "@/i18n";
import { ACCENT, AWAITING, TPX, TPY, TX, TY, edgeLook, wrap2 } from "./collaboration";
import type { CollabState } from "./useCollaboration";

type Satellite = { key: string; label: string; sub: string; stroke: string; dash: string; kind: "person" | "project"; hot: boolean; tag?: string; onClick: () => void };

export function mapOf(ctx: DemoContext, t: T, s: CollabState, x: {
  st: Initiative | null; sp: OrgPerson | null; stuck: Initiative["stuckOn"] | null; stMembers: ReturnType<typeof namedMembers>;
  spProjects: Initiative[]; spCoworkers: ReturnType<typeof coworkersOf>; spWaiting: Initiative[]; stuckHere: Initiative[];
  personOf: (name: string) => OrgPerson | null; pickProject: (id: string) => void; pickPerson: (name: string) => void;
}) {
  const { D } = ctx;
  const { treeMode, collapsed, setCollapsed, fit, setFit, canvas: { fitBox } } = s;
  const { st, sp, stuck, stMembers, spProjects, spCoworkers, spWaiting, stuckHere, personOf, pickProject, pickPerson } = x;
  const litNames = new Set<string>(st ? stMembers.map((m) => m.name) : sp ? [sp.name, ...spCoworkers.map((c) => c.name)] : []);
  if (stuck) litNames.add(stuck.name);
  const treeLines: { a: string; b: string; stroke: string; dash: string }[] = st
    ? pairs(stMembers.map((m) => m.name)).map(([a, b]) => ({ a, b, ...edgeLook(st.status) }))
    : sp ? spCoworkers.map((c) => ({ a: sp.name, b: c.name, ...edgeLook(c.shared[0].status) })) : [];
  if (st && stuck) stMembers.forEach((m) => { if (m.name !== stuck.name) treeLines.push({ a: m.name, b: stuck.name, stroke: ACCENT, dash: "4 5" }); });
  if (sp) spWaiting.forEach((t) => namedMembers(t).forEach((m) => { litNames.add(m.name); treeLines.push({ a: m.name, b: sp.name, stroke: ACCENT, dash: "4 5" }); }));
  const stuckAt = new Map<string, string>(); // person -> what is waiting there, for the tree marker
  if (st && stuck) stuckAt.set(stuck.name, st.stage);
  if (sp) stuckHere.forEach((t) => stuckAt.set(sp.name, t.stage));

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

  // Satellites of the mind map.
  const sats: Satellite[] = st
    ? [
      ...stMembers.map((m) => ({ key: m.name, label: m.name, sub: m.role, ...edgeLook(st.status), kind: "person" as const, hot: stuck?.name === m.name, tag: stuck?.name === m.name ? st.stage : undefined, onClick: () => pickPerson(m.name) })),
      ...(stuck && !stMembers.some((m) => m.name === stuck.name)
        ? [{ key: stuck.name, label: stuck.name, sub: personOf(stuck.name)?.role ?? "", stroke: ACCENT, dash: "4 5", kind: "person" as const, hot: true, tag: st.stage, onClick: () => pickPerson(stuck.name) }]
        : []),
    ]
    : sp
      ? [
        ...spProjects.map((pr) => ({ key: pr.id, label: pr.name, sub: pr.stage, ...edgeLook(pr.status), kind: "project" as const, hot: pr.stuckOn?.name === sp.name, tag: pr.stuckOn?.name === sp.name ? t("dashboard.collabStuckHere") : undefined, onClick: () => pickProject(pr.id) })),
        ...spWaiting.map((pr) => ({ key: pr.id, label: pr.name, sub: pr.stage, stroke: ACCENT, dash: "4 5", kind: "project" as const, hot: true, tag: t("dashboard.collabWaitingOnThem"), onClick: () => pickProject(pr.id) })),
      ]
      : [];
  const centre = st ? wrap2(st.name) : sp ? [sp.name] : ["—"];
  const centreR = sp ? 30 : 44;
  const centreSub = st ? (stMembers.length ? t("dashboard.collabNPeople", { n: stMembers.length }) : t("dashboard.collabNobodyAssigned")) : sp ? sp.role : "";

  return { litNames, treeLines, stuckAt, shown, tree, pos, fitAll, fitSelection, toggleFold, hasReports, chain, chainLook, sats, centre, centreR, centreSub };
}
