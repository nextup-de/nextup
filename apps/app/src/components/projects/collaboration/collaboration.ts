// Pure parts of the collaboration page (CollaborationView): its kinds, colours, the status order and the
// geometry of the mind map and the org tree.
import type { Initiative, InitiativeStatus } from "@/features/company/types";
import type { State } from "@/features/cases/reducer";
import { splitBody } from "@/features/ideas/brief";
import type { ReducedProject } from "@/features/projects/types";

export type Sel = { kind: "project"; id: string } | { kind: "person"; name: string } | { kind: "none" };
export type TreeMode = "chain" | "lines";
export type ProjectSort = "wait" | "status" | "title" | "people";
export type PersonSort = "name" | "dept" | "role";
export type PeopleScope = "linked" | "all";

export const INK = "var(--nh-brand-ink)", ACCENT = "var(--nh-accent)", MUTE = "var(--nh-ghost)";
// The statuses in the order the lists use; the first is the one that waits on a decision.
export const STATUS_ORDER = Object.keys({ "Awaiting decision": 0, "In trial": 0, Building: 0, Proposed: 0, Shipped: 0 } satisfies Record<InitiativeStatus, 0>) as InitiativeStatus[];
export const AWAITING = STATUS_ORDER[0];
export const ASPECT = ["xMidYMid", "meet"].join(" "); // the map scales to fit its box
export const edgeLook = (status: InitiativeStatus) =>
  status === "Shipped" ? { stroke: INK, dash: "0" } : status === AWAITING ? { stroke: ACCENT, dash: "0" } : status === "Proposed" ? { stroke: MUTE, dash: "7 7" } : { stroke: "var(--nh-mute-2)", dash: "0" };
export const waitDays = (t: Initiative) => (t.status === AWAITING ? Number(/(\d+)/.exec(t.stage)?.[1] ?? 0) : -1);
export const isNamed = (n: string) => n !== "—" && n !== "Anonymous";
// "Started because: ..." for a project - the first sentence of the idea it came from.
const firstSentence = (s: string) => (/^.*?[.!?](\s|$)/.exec(s.trim())?.[0] ?? s).trim();
export const whyOf = (S: State, p: ReducedProject) => {
  const c = S.cases.find((x) => p.sources.includes(x.id));
  if (c) return firstSentence(splitBody(c.body).description || c.title);
  const i = S.ideas.find((x) => p.sources.includes(x.id));
  return firstSentence(i?.rationale || p.title);
};

// Mind map geometry: the selection in the middle, its satellites on an ellipse around it.
export const MW = 620, MH = 250, MCX = MW / 2, MCY = MH / 2 + 4;
const MRX = 236, MRY = 86;
export const satellite = (i: number, n: number) => {
  const a = ((-90 + (i * 360) / Math.max(n, 1)) * Math.PI) / 180;
  return { x: MCX + MRX * Math.cos(a), y: MCY + MRY * Math.sin(a) };
};
export const spoke = (x: number, y: number) => "M " + MCX + " " + MCY + " Q " + (MCX + (x - MCX) * 0.5) + " " + (MCY + (y - MCY) * 0.15) + " " + x + " " + y;
// Two lines at most for the label in the middle.
export const wrap2 = (s: string, max = 13): string[] => {
  if (s.length <= max) return [s];
  const cut = s.lastIndexOf(" ", max);
  const at = cut > 6 ? cut : max;
  const rest = s.slice(at + 1);
  return [s.slice(0, at), rest.length > max + 2 ? rest.slice(0, max) + "…" : rest];
};

// Org tree geometry, grid units from layoutTree() to pixels.
export const TX = 90, TY = 80, TPX = 40, TPY = 34;

// Rows per page in the two windows. Fixed, so the page scrolls like every other view.
export const PROJECT_PAGE = 5, PEOPLE_PAGE = 8;

type Pt = { x: number; y: number };
export const orth = (a: Pt, b: Pt) => "M " + a.x + " " + a.y + " V " + (a.y + TY / 2) + " H " + b.x + " V " + b.y;
export const curve = (a: Pt, b: Pt) => {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, bulge = Math.min(28, len * 0.12);
  return "M " + a.x + " " + a.y + " Q " + ((a.x + b.x) / 2 - (dy / len) * bulge) + " " + ((a.y + b.y) / 2 + (dx / len) * bulge) + " " + b.x + " " + b.y;
};
