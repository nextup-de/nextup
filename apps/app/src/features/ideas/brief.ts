// The AI brief shown beside an inbox item: five scores with their reasoning, what the AI found, who
// it affects, the decisions on offer, and the numbered sources behind every claim. An idea gets
// briefFor(), a case briefForCase() (case-brief.ts). Pure: facts in, a plain object out - the inbox renders it,
// nothing here knows about React.
//
// Demo honesty: the briefs are written content (brief-demo.ts), matched to the seed ideas they
// were designed for. An idea without one gets a short brief built from its own seed fields, so
// every sentence on the page still traces back to something in the seed. A model can replace
// either later without changing this shape.
import { profileOf } from "@/features/demo/profiles";
import type { Dept, Idea, OrgPerson } from "@/features/company/types";
import { createT, type MessageKey, type T } from "@/i18n";
import { BRIEFS } from "./brief-demo";

// ── what a written brief contains ──

type SourceKind = "PDF" | "XLSX" | "CSV" | "DOCX" | "PPTX" | "PNG" | "DATA" | "IDEA" | "WEB";
export type Source = { name: string; where: string; ext: SourceKind };

// Reasoning blocks. `c` lists source keys; they become numbered citations in numberBlocks().
export type Block =
  | { t: "text"; h: string; p: string; c: string[] }
  | { t: "facts"; items: { k: string; v: string; c: string[] }[] }
  | { t: "steps"; items: { label: string; owner: string; dur: string }[]; c: string[] }
  | { t: "compare"; title: string; rows: { label: string; value: number; display: string; us?: boolean }[]; c: string[] }
  | { t: "quote"; h: string; q: string; who: string; role: string; c: string[] }
  | { t: "split"; ups: { t: string; c: string[] }[]; downs: { t: string; c: string[] }[] };

export const SCORE_LABELS = ["Value", "Feasibility", "Cost", "Fit", "Risk"] as const;
type ScoreLabel = (typeof SCORE_LABELS)[number];

// One button in the decision card. An idea offers DECISIONS; a case offers its own four, all live.
export type Action = { key: string; label: string; live: boolean; danger?: boolean };
// The five decisions on an idea. Only approve and info have events today (idea.approved,
// idea.asked); the other three wait on new event types.
type DecisionKey = "approve" | "pilot" | "info" | "route" | "decline";
const DECISIONS: { key: DecisionKey; label: MessageKey; live: boolean; danger?: boolean }[] = [
  { key: "approve", label: "brief.decisionApprove", live: true },
  { key: "pilot", label: "brief.decisionPilot", live: false },
  { key: "info", label: "brief.decisionInfo", live: true },
  { key: "route", label: "brief.decisionRoute", live: false },
  { key: "decline", label: "brief.decisionDecline", live: false, danger: true },
];
const decisionsIn = (t: T): Action[] => DECISIONS.map((d) => ({ ...d, label: t(d.label) }));
const IDEA_SCORE_LABEL: Record<ScoreLabel, MessageKey> = {
  Value: "brief.scoreValue", Feasibility: "brief.scoreFeasibility", Cost: "brief.scoreCost", Fit: "brief.scoreFit", Risk: "brief.scoreRisk",
};
const EN = createT("en");

type BriefCiteField = "summary" | "lead" | "bars" | "after" | "rec" | "pattern" | "similar";

export type WrittenBrief = {
  description: string;
  context?: string;
  prompts: { label: string; text: string }[];
  files: { name: string; size: string }[];
  categories: string[];
  affects: { depts: string[]; people: string[]; ai: string[]; why: Record<string, string> };
  scores: { value: number; note: string; blocks: Block[] }[]; // one per SCORE_LABELS entry, value 0-100
  summary: string;
  lead: string;
  bars?: { title: string; rows: { label: string; value: number; display: string }[]; note: string };
  after: string;
  rec: DecisionKey;
  recText: string;
  next: string;
  by: string;
  timeline?: { title: string; steps: { when: string; what: string; now?: boolean }[] };
  questions: string[];
  pattern: string;
  similar: { title: string; where: string; status: string; match: number | null; note?: string }[];
  routing: { name: string; role: string; why: string }[];
  cites: Partial<Record<BriefCiteField, string[]>>;
  sources: Record<string, Source>;
  feed: { supporters: number; sentiment: string; comments: { name: string; role: string; text: string; daysAgo: number }[] };
};

// ── what the inbox renders ──

export type Numbered = { n: number } & Source;
export type NumberedBlock =
  | { t: "text"; h: string; p: string; cites: number[] }
  | { t: "facts"; items: { k: string; v: string; cites: number[] }[] }
  | { t: "steps"; items: { label: string; owner: string; dur: string; cites: number[] }[] }
  | { t: "compare"; title: string; rows: { label: string; display: string; pct: number; us: boolean }[]; cites: number[] }
  | { t: "quote"; h: string; q: string; who: string; role: string; cites: number[] }
  | { t: "split"; ups: { t: string; cites: number[] }[]; downs: { t: string; cites: number[] }[] };

/** anonymous: raised under a handle - no name, no details. */
export type Person = { name: string; role: string; dept: string; location: string; email: string; anonymous?: boolean };
export type AffectedDept = { id: string; name: string; ai: boolean; why: string | null; members: Person[] };
export type AffectedPerson = Person & { ai: boolean; why: string | null };

export type IdeaBrief = {
  written: boolean; // false: built from the seed fields only
  author: Person;
  description: string;
  context: string | null;
  prompts: { label: string; text: string }[];
  files: { name: string; short: string; size: string; ext: string }[];
  categories: string[];
  depts: AffectedDept[];
  people: AffectedPerson[];
  scores: { label: string; value: number; note: string; blocks: NumberedBlock[]; sources: Numbered[] }[];
  /** The case's score out of 100 (features/scoring), the one the summary names; null when the brief was written without one. */
  score: number | null;
  summary: string;
  lead: string | null;
  bars: { title: string; rows: { label: string; display: string; pct: number }[]; note: string } | null;
  after: string | null;
  actions: Action[]; // the decision card's buttons, in order
  rec: string; // the key of the action the AI suggests ("" for none)
  recText: string;
  next: string | null;
  by: string | null;
  timeline: WrittenBrief["timeline"] | null;
  questions: string[];
  pattern: string;
  similar: WrittenBrief["similar"];
  routing: WrittenBrief["routing"];
  cites: Record<BriefCiteField, number[]>;
  sources: Numbered[];
  feed: WrittenBrief["feed"];
};

export type BriefContext = {
  t?: T;
  people: readonly OrgPerson[];
  depts: readonly Dept[];
  ideas: readonly Idea[];
  briefs?: Readonly<Record<string, WrittenBrief>>;
};

// ── small pure helpers the page also uses ──

export const extOf = (file: string) => (file.split(".").pop() ?? "").toUpperCase();

// Long attachment names are cut in the middle so the extension stays visible (first 13 + … + last 9).
export const shortFileName = (name: string) => (name.length > 24 ? name.slice(0, 13) + "…" + name.slice(-9) : name);

// The file-type tag's colour family.
export type TagTone = "red" | "green" | "violet" | "blue" | "grey";
export function tagTone(ext: string): TagTone {
  if (ext === "PDF") return "red";
  if (/XLS|CSV/.test(ext)) return "green";
  if (/PNG|JPE?G/.test(ext)) return "violet";
  if (/DOC|PPT/.test(ext)) return "blue";
  return "grey";
}

// The inbox badge: red only once an item is more than a week late; a few days late reads grey.
export type BadgeTone = "late" | "overdue" | "left" | "paused";
export const badgeTone = (due: number, paused = false): BadgeTone => (paused ? "paused" : due < -7 ? "late" : due < 0 ? "overdue" : "left");

// Turns source keys into numbers in first-cited order, and returns the numbered list.
export function numberBlocks(blocks: readonly Block[], pool: Readonly<Record<string, Source>>): { blocks: NumberedBlock[]; sources: Numbered[] } {
  const order: string[] = [];
  const cite = (keys: readonly string[]) =>
    keys.filter((k) => pool[k]).map((k) => { if (!order.includes(k)) order.push(k); return order.indexOf(k) + 1; });
  const out = blocks.map((b): NumberedBlock => {
    switch (b.t) {
      case "text": return { t: "text", h: b.h, p: b.p, cites: cite(b.c) };
      case "facts": return { t: "facts", items: b.items.map((x) => ({ k: x.k, v: x.v, cites: cite(x.c) })) };
      case "steps": { // the citation sits on the last step
        const cs = cite(b.c);
        return { t: "steps", items: b.items.map((x, i) => ({ ...x, cites: i === b.items.length - 1 ? cs : [] })) };
      }
      case "compare": {
        const max = Math.max(...b.rows.map((r) => r.value), 0) || 1;
        const cites = cite(b.c);
        const rows = b.rows.map((r) => ({ label: r.label, display: r.display, pct: Math.max(4, (r.value / max) * 100), us: !!r.us }));
        return { t: "compare", title: b.title, cites, rows };
      }
      case "quote": return { t: "quote", h: b.h, q: b.q, who: b.who, role: b.role, cites: cite(b.c) };
      case "split": {
        const side = (points: typeof b.ups) => points.map((x) => ({ t: x.t, cites: cite(x.c) }));
        return { t: "split", ups: side(b.ups), downs: side(b.downs) };
      }
    }
  });
  return { blocks: out, sources: order.map((k, i) => ({ n: i + 1, ...pool[k] })) };
}

// "C. Ilg, Ops" -> "C. Ilg"
const proposerOf = (idea: Pick<Idea, "proposedBy">) => idea.proposedBy.split(", ")[0];

export function personOf(name: string, ctx: BriefContext, fallbackRole = ""): Person {
  const p = ctx.people.find((x) => x.name === name);
  const dept = p ? ctx.depts.find((d) => d.id === p.dept)?.name ?? p.dept : "";
  return { name, role: p?.role ?? fallbackRole, dept, ...profileOf(name) };
}

// Someone on the org chart, as a profile card shows them; null for anyone who is not (a handle, "You").
export const personFor = (name: string, ctx: BriefContext): Person | null => (ctx.people.some((p) => p.name === name) ? personOf(name, ctx) : null);

// The brief for one idea: the written one if there is one, otherwise one built from the seed.
export function briefFor(idea: Idea, ctx: BriefContext): IdeaBrief {
  const written = (ctx.briefs ?? BRIEFS)[idea.id];
  const [, deptHint = ""] = idea.proposedBy.split(", ");
  return fromWritten(written ?? derivedBrief(idea, ctx), personOf(proposerOf(idea), ctx, deptHint), ctx, !!written);
}

/** The bars with their lengths in percent of the longest one. */
function barsOf({ title, note, rows }: NonNullable<WrittenBrief["bars"]>): NonNullable<IdeaBrief["bars"]> {
  const max = Math.max(...rows.map((r) => r.value), 0) || 1;
  return { title, note, rows: rows.map((r) => ({ label: r.label, display: r.display, pct: Math.max(3, (r.value / max) * 100) })) };
}

// A written brief (or one derived from the seed) as the page renders it: departments and people resolved
// on the org chart, sources numbered in first-cited order.
export function fromWritten(w: WrittenBrief, author: Person, ctx: BriefContext, written: boolean): IdeaBrief {
  const t = ctx.t ?? EN;
  const aiWhy = (key: string) => (w.affects.ai.includes(key) ? w.affects.why[key] ?? t("brief.aiWhy") : null);

  const depts = w.affects.depts.map((id): AffectedDept => ({
    id, name: ctx.depts.find((d) => d.id === id)?.name ?? id, ai: w.affects.ai.includes(id), why: aiWhy(id),
    members: ctx.people.filter((p) => p.dept === id).map((p) => personOf(p.name, ctx)),
  }));
  const people = w.affects.people.map((n): AffectedPerson => ({ ...personOf(n, ctx), ai: w.affects.ai.includes(n), why: aiWhy(n) }));

  const scores = w.scores.map((s, i) => ({ label: t(IDEA_SCORE_LABEL[SCORE_LABELS[i]]), value: s.value, note: s.note, ...numberBlocks(s.blocks, w.sources) }));

  // The brief's own source list: what the brief cites first, then the attachments, then whatever
  // the score reasoning used - each once, numbered in that order.
  const sources: Numbered[] = [];
  const add = (s: Source) => { if (!sources.some((x) => x.name === s.name)) sources.push({ n: sources.length + 1, ...s }); };
  const citedKeys = [...new Set(Object.values(w.cites).flat())].filter((k) => w.sources[k]);
  citedKeys.forEach((k) => add(w.sources[k]));
  w.files.forEach((f) => add({ name: f.name, where: t("brief.attachedBy", { name: author.name }), ext: toKind(extOf(f.name)) }));
  scores.forEach((s) => s.sources.forEach(({ name, where, ext }) => add({ name, where, ext })));
  const numOf = (k: string) => sources.find((s) => s.name === w.sources[k]?.name)?.n ?? null;
  const numbersOf = (field: BriefCiteField) => (w.cites[field] ?? []).map(numOf).filter((n): n is number => n !== null);
  const fields = ["summary", "lead", "bars", "after", "rec", "pattern", "similar"] as const;
  const cites = Object.fromEntries(fields.map((f) => [f, numbersOf(f)])) as Record<BriefCiteField, number[]>;

  return {
    written,
    author,
    description: w.description,
    context: w.context ?? null,
    prompts: w.prompts,
    files: w.files.map((f) => ({ ...f, short: shortFileName(f.name), ext: extOf(f.name) })),
    categories: w.categories,
    depts, people, scores, score: null,
    summary: w.summary,
    lead: w.lead || null,
    bars: w.bars ? barsOf(w.bars) : null,
    after: w.after || null,
    actions: decisionsIn(t), rec: w.rec, recText: w.recText,
    next: w.next || null, by: w.by || null,
    timeline: w.timeline ?? null,
    questions: w.questions,
    pattern: w.pattern,
    similar: w.similar,
    routing: w.routing,
    cites, sources,
    feed: w.feed,
  };
}

const KINDS: readonly SourceKind[] = ["PDF", "XLSX", "CSV", "DOCX", "PPTX", "PNG", "DATA", "IDEA", "WEB"];
/** Old Office endings count as the new ones; anything unknown is data. */
function toKind(ext: string): SourceKind {
  if ((KINDS as readonly string[]).includes(ext)) return ext as SourceKind;
  return ext === "XLS" ? "XLSX" : ext === "DOC" ? "DOCX" : "DATA";
}

/** The five scores of an idea nobody wrote a brief for, in the order of SCORE_LABELS. */
function derivedScores(idea: Idea, t: T): WrittenBrief["scores"] {
  const c = idea.criteria;
  const fact = (k: string, v: string) => ({ k, v, c: ["seed"] });
  const facts = (...items: ReturnType<typeof fact>[]): Block[] => [{ t: "facts", items }];
  const text = (h: string, p: string): Block[] => [{ t: "text", h, p, c: ["seed"] }];
  return [
    {
      value: idea.upside.startsWith("€") ? 75 : 50,
      note: t("brief.noteExpected", { upside: idea.upside }),
      blocks: facts(fact(t("brief.expected"), idea.expected), fact(t("brief.upside"), idea.upside)),
    },
    {
      value: idea.blocker ? 55 : 75,
      note: idea.blocker ?? t("brief.noBlocker"),
      blocks: text(t("brief.whatItTakes"), idea.teamNote),
    },
    {
      value: 70,
      note: t("brief.noteEffort", { effort: idea.effort }),
      blocks: facts(fact(t("brief.effort"), idea.effort)),
    },
    {
      value: c.fit ? 80 : 50,
      note: c.fit ? t("brief.noteStrategic") : t("brief.noteNoStrategic"),
      blocks: facts(fact(t("brief.strategicFit"), c.fit ? t("brief.yes") : t("brief.no")), fact(t("brief.kpiMoved"), c.kpi ?? t("brief.noneNamed"))),
    },
    {
      value: c.urgent ? 60 : 70,
      note: c.urgent ? t("brief.noteUrgent") : t("brief.noteNotUrgent"),
      blocks: text(t("brief.whatCouldGoWrong"), idea.blocker ?? t("brief.nothingNamed")),
    },
  ];
}

// An idea nobody wrote a brief for: only what the seed says, nothing invented.
function derivedBrief(idea: Idea, ctx: BriefContext): WrittenBrief {
  const t = ctx.t ?? EN;
  const author = proposerOf(idea);
  const dept = ctx.people.find((p) => p.name === author)?.dept;
  const c = idea.criteria;
  return {
    description: idea.rationale,
    prompts: [{ label: t("brief.expected"), text: idea.expected }, { label: t("brief.effort"), text: idea.effort }],
    files: [],
    categories: [c.kpi ?? t("brief.noKpi"), c.fit ? t("brief.strategicFit") : t("brief.outsideStrategy")],
    affects: { depts: dept ? [dept] : [], people: idea.team.filter((n) => ctx.people.some((p) => p.name === n) && n !== author), ai: [], why: {} },
    scores: derivedScores(idea, t),
    summary: idea.rationale,
    lead: "", after: "",
    rec: "info",
    recText: t("brief.noBriefYet", { name: author }),
    next: "", by: "",
    questions: [],
    pattern: t("brief.patternNoneIdeas"),
    similar: [],
    routing: [],
    cites: { summary: ["seed"] },
    sources: { seed: { name: idea.title, where: t("brief.sourceIdeaWhere"), ext: "IDEA" } },
    feed: { supporters: 0, sentiment: t("brief.sentimentTooFew"), comments: [] },
  };
}

// ── a case's text ──

// A case body as the raise page writes it: the first paragraph says what it is, a "*Label* text" line is a
// fact (the start page's prompts, the demo script's main points), every other paragraph is context.
export function splitBody(body: string): { description: string; context: string | null; facts: { label: string; text: string }[] } {
  const facts: { label: string; text: string }[] = [], rest: string[] = [];
  for (const line of body.split("\n")) {
    const m = /^\*([^*]{1,40})\*\s*(.*)$/.exec(line.trim());
    if (!m) rest.push(line);
    else if (m[2].trim()) facts.push({ label: m[1].trim(), text: m[2].trim() });
  }
  const [description = "", ...more] = rest.join("\n").trim().split(/\n\s*\n/);
  return { description: description.trim(), context: more.join("\n\n").trim() || null, facts };
}
