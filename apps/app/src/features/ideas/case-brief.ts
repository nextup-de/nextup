// The brief of a case in a team leader's inbox: the same view an idea gets, built only from the case's own facts - the score
// parts features/cases/score uses, the routing map and the promise clock. Nothing is invented; every row cites the case, the map
// or the promise. The scores are in case-scores.ts, what to do about the case in case-advice.ts.
import type { ReducedCase } from "@/features/cases/reducer";
import type { Route } from "@/features/company/types";
import { splitBody } from "@/features/cases/body";
import { scoreCase } from "@/features/cases/score";
import { createT } from "@/i18n";
import { isHandle } from "@/lib/utils/format";
import {
  fromWritten, NO_PROFILE, numberBlocks, personFor, personOf,
  type AffectedPerson, type BriefContext, type IdeaBrief, type Numbered, type Person,
} from "./brief";
import { adviceFor, type Advice } from "./case-advice";
import { readingOf, type CaseFacts, type CaseReading } from "./case-facts";
import { caseScores, caseSources } from "./case-scores";

const EN = createT("en");

/** Who raised it: a handle stays a handle, and somebody not on the org chart shows what the case knows. */
function authorOf(c: ReducedCase, ctx: BriefContext): Person {
  const asPosted = { name: c.from, role: c.fromDept, dept: c.fromDept };
  if (isHandle(c.from)) return { ...asPosted, ...NO_PROFILE, anonymous: true };
  return personFor(c.from, ctx) ?? { ...asPosted, ...(ctx.profileOf?.(c.from) ?? NO_PROFILE) };
}

/** The people behind the case who are on the org chart; the AI added none of them. */
const supporters = (f: CaseFacts, ctx: BriefContext): AffectedPerson[] =>
  f.affected.map((name) => personFor(name, ctx)).filter((p): p is Person => p !== null).map((p) => ({ ...p, ai: false, why: null }));

function routingOf({ c: { route }, t }: CaseReading, ctx: BriefContext): IdeaBrief["routing"] {
  if (!route) return [];
  return [
    { name: route.owner.name, role: route.owner.role, why: t("brief.whyOwner", { type: route.type }) },
    { name: route.deputy, role: personFor(route.deputy, ctx)?.role ?? t("brief.deputy"), why: t("brief.whyDeputy") },
  ];
}

/** A department with its people. */
function deptOf(id: string, ctx: BriefContext): IdeaBrief["depts"][number] {
  const members = ctx.people.filter((p) => p.dept === id).map((p) => personOf(p.name, ctx));
  return { id, name: ctx.depts.find((d) => d.id === id)?.name ?? id, ai: false, why: null, members };
}

/** The departments it affects: those the raiser named, in their order; where nobody named one, the department that owns the route. */
function affectedDepts(f: CaseFacts, route: Route | null, ctx: BriefContext): IdeaBrief["depts"] {
  const named = f.affected.flatMap((name) => ctx.depts.filter((d) => d.name === name));
  if (named.length) return named.map((d) => deptOf(d.id, ctx));
  return route ? [deptOf(route.owner.dept, ctx)] : [];
}

/** The case in short lines: its worth, the facts of its text, its flag, who owns it, how long it has been open, where it has been. */
function promptsOf({ c, f, t, ownerIsMe }: CaseReading, textFacts: IdeaBrief["prompts"]): IdeaBrief["prompts"] {
  const nobody = f.side === "raiser" ? t("brief.nobodyTriageDesk") : t("brief.nobodyYouTriage");
  const owner = c.route ? (ownerIsMe ? t("brief.you") : c.route.owner.name) + " · " + c.route.type : nobody;
  const openDays = t("brief.openDays", { count: c.clock });
  return [
    { label: t("brief.worth"), text: c.upside || t("brief.notEstimated") },
    ...textFacts,
    ...(c.reason ? [{ label: t("brief.flaggedAs"), text: c.reason }] : []),
    { label: t("brief.ownerOnMap"), text: owner },
    { label: t("brief.openFor"), text: c.status === "asked" ? t("brief.openPaused", { days: openDays }) : openDays },
    ...(f.history ? [{ label: t("brief.history"), text: f.history }] : []),
  ];
}

/** The case's score out of 100, and the sentence that says what the case is and where the points come from. */
function scoreLine({ c, f, t }: CaseReading): { score: number; summary: string } {
  const evidence = { affected: f.affected.length, evidence: f.attachments, updates: f.updates };
  const { value: score, parts } = scoreCase({ ...c, ...evidence }, f.promiseDays, t);
  const from = c.kind === "idea" ? t("brief.summaryIdea", { dept: c.fromDept }) : t("brief.summaryProblem", { dept: c.fromDept });
  const what = c.reason ? t("brief.summaryFlagged", { what: from, reason: c.reason }) : from;
  if (parts.length === 0) return { score, summary: t("brief.summaryScore", { what, score }) };
  // Each part as it is written (lower-casing it broke German nouns: "nutzen genannt"), one · between them.
  return { score, summary: t("brief.summaryScoreParts", { what, score, parts: parts.map((p) => p.label).join(" · ") }) };
}

/** The scores with numbered citations, the numbered sources they share, and the numbers for given source keys. */
function numberedScores(r: CaseReading) {
  const pool = caseSources(r);
  const scores = caseScores(r).map(({ blocks, ...score }) => ({ ...score, ...numberBlocks(blocks, pool) }));
  const sources: Numbered[] = [];
  for (const { name, where, ext } of scores.flatMap((s) => s.sources)) {
    if (!sources.some((x) => x.name === name)) sources.push({ n: sources.length + 1, name, where, ext });
  }
  const cite = (key: keyof typeof pool): number[] => sources.filter((s) => s.name === pool[key].name).map((s) => s.n);
  return { scores, sources, cite };
}

/**
 * A case with a written brief (what the raise page worked out, or the static demo's) shows all of it: the files, who it
 * affects and why, the five dials, who receives it. The decision part - the buttons, the advice for whoever reads it now,
 * the clock - stays the case's own.
 */
function withWritten(b: IdeaBrief, advice: Advice, routing: IdeaBrief["routing"], behind: AffectedPerson[], count: number): IdeaBrief {
  return {
    ...b, ...advice,
    cites: { ...b.cites, rec: [] }, // the "why" is the case's own sentence, not the brief's
    people: [...b.people, ...behind.filter((p) => !b.people.some((y) => y.name === p.name))],
    routing: b.routing.length ? b.routing : routing,
    feed: { ...b.feed, supporters: Math.max(b.feed.supporters, count) },
  };
}

export function briefForCase(c: ReducedCase, ctx: BriefContext, f: CaseFacts): IdeaBrief {
  const t = ctx.t ?? EN;
  const r = readingOf(c, f, t);
  const { route } = c;
  const author = authorOf(c, ctx);
  const advice = adviceFor(r);
  const routing = routingOf(r, ctx);
  const people = supporters(f, ctx);
  const count = f.affected.length;

  const written = ctx.briefs?.[c.id];
  if (written) return withWritten(fromWritten(written, author, ctx, true), advice, routing, people, count);

  const linked = c.linkedIdea ? ctx.ideas.find((i) => i.id === c.linkedIdea) : null;
  const body = splitBody(c.body);
  const { scores, sources, cite } = numberedScores(r);
  return {
    written: false, author,
    description: body.description || c.title, context: body.context,
    prompts: promptsOf(r, body.facts),
    files: [],
    categories: [c.kind === "idea" ? t("brief.idea") : t("brief.problem"), c.fromDept, ...(route ? [route.type] : [])],
    depts: affectedDepts(f, route, ctx),
    people,
    scores, ...scoreLine(r),
    lead: null, bars: null, after: null,
    ...advice,
    timeline: null,
    questions: c.upside ? [] : [t("brief.questionWorth")],
    pattern: linked ? t("brief.patternLinked", { title: linked.title }) : t("brief.patternNone"),
    similar: [],
    routing,
    cites: { summary: cite("case"), lead: [], bars: [], after: [], rec: cite(advice.rec === "hand" ? "map" : "case"), pattern: [], similar: [] },
    sources,
    feed: { supporters: count, sentiment: count ? t("brief.standsBehind", { count }) : t("brief.noteNoSupport"), comments: [] },
  };
}
