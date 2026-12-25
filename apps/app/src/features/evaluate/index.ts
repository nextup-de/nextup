// NextUp's evaluation of one raised problem or idea. It reads the company context the demo
// seed carries - org chart, routing map (who owns which decision type), known problems, the
// spend rule, goals - and returns what it checked, step by step, plus where the case goes and
// what it is worth. Pure: facts in, steps out. The page animates the steps; nothing here waits.
//
// Demo honesty: this is arithmetic over the seed, not a model. Every step names the fact it
// used, so a manager can ask "where did that come from?" and get an answer.
import type { CaseKind, Visibility } from "@/features/cases/events";
import type { CaseProposal } from "@/features/cases/events/case";
import type { OrgPerson, Problem, RolePersona, Route, SeedGoal, SpendRule } from "@/features/company/types";
import { propose, ROUTER_VERSION } from "@/features/routing";
import type { BrainProposal } from "@/features/routing/brain";
import { scoreCase, type Score } from "@/features/cases/score";
import { DEFAULT_LOCALE, translate, type Locale, type MessageKey } from "@/i18n";

export type EvalInput = {
  kind: CaseKind; text: string; context?: string; affected: string[]; attachments: number;
  who: { name: string; line: string; handle: string | null }; visibility?: Visibility; seenBy?: string[];
};
export type KnownCase = { id?: string; title: string; from: string; age: number; open: boolean };
export type EvalContext = {
  routes: readonly Route[]; people: readonly OrgPerson[]; personas: readonly RolePersona[]; problems: readonly Problem[];
  cases: readonly KnownCase[]; promiseDays: number; goals: readonly SeedGoal[]; spend: SpendRule | null;
};
type EvalStep = { id: string; title: string; detail: string };
export type Evaluation = {
  steps: EvalStep[];
  route: Route | null; confidence: number;
  lead: string; // the desk it lands on first: the raiser's own team lead
  leadIs: "lead" | "route" | "triage"; // what `lead` is: the team lead, the proposed route's owner (no lead known), or the triage desk
  passesTo: string | null; // where the lead passes it if it is not theirs
  similar: Problem | null; // a known problem it looks like
  sameAs: KnownCase | null; // a case someone already raised that reads like this one
  score: Score;
  payload: {
    kind: CaseKind; title: string; body: string; upside: string; routeId: string | null; assignee: string; fromDept: string; reason: string;
    affected: string[]; attachments: number; proposal: CaseProposal; visibility?: Visibility; seenBy?: string[];
  };
};

// Words that say nothing about what a text is about, however often two texts share them.
const FILLER = new Set(("that this with from have been were will would could should there their they them then than what when where which while " +
  "about after before also into only just more most much some such very still even each every other over under again once here does done " +
  "four five three week weeks today said says make made take like want need know think back away same").split(" "));
export const words = (s: string) => (s.toLowerCase().match(/[a-zäöüß€0-9]{4,}/g) ?? []).filter((w) => !FILLER.has(w));

// The closest of `items` by shared words (4+ letters, no filler): three, or two that are half of the
// item's own words - a long text shares a word or two with almost anything.
export function closest<T>(text: string, items: readonly T[], of: (t: T) => string): T | null {
  const w = new Set(words(text));
  let best: T | null = null, bestHits = 0;
  for (const it of items) {
    const own = new Set(words(of(it)));
    const hits = [...own].filter((x) => w.has(x)).length;
    if ((hits >= 3 || (hits === 2 && hits * 2 >= own.size)) && hits > bestHits) { best = it; bestHits = hits; }
  }
  return best;
}

// A goal's keys as whole words or word starts ("wait" in "waiting", never "mes" in "comes").
const says = (lower: string, key: string) => new RegExp("\\b" + key.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(lower);
const goalHits = (text: string, g: { keys: readonly string[] }) => { const lower = text.toLowerCase(); return g.keys.filter((k) => says(lower, k)).length; };

// The goal an idea serves: the one with the most of its keys in the text, and at least two - one shared
// word ("tooling" in a list of problem types) does not make an idea about a goal.
export function goalOf<G extends { keys: readonly string[] }>(text: string, goals: readonly G[]): G | null {
  let best: G | null = null, bestHits = 1;
  for (const g of goals) { const n = goalHits(text, g); if (n > bestHits) { best = g; bestHits = n; } }
  return best;
}

type Say = (key: MessageKey, params?: Record<string, string | number>) => string;
/** What was found out about the input, before it is put into words. `full`: the one line and the optional context. */
type Findings = Omit<Evaluation, "steps" | "payload"> & { full: string; goal: SeedGoal | null };

// The route it is proposed for: the brain's answer when there is one, else the keyword router's.
function proposedRoute(full: string, ctx: EvalContext, brain: BrainProposal | null): Pick<Evaluation, "route" | "confidence"> {
  if (!brain) return propose(full, ctx.routes) ?? { route: null, confidence: 0 };
  const route = ctx.routes.find((r) => r.id === brain.proposal.routeId) ?? null;
  return { route, confidence: route ? brain.proposal.confidence : 0 };
}

// The first desk: the raiser's team lead, else (a company whose personas have no names) the owner of the route
// it is proposed for, else the triage desk. An empty name is no desk: it showed as "?" in the studio.
function firstDesk(who: EvalInput["who"], ctx: EvalContext, route: Route | null): Pick<Evaluation, "lead" | "leadIs"> {
  const named = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);
  const me = ctx.people.find((p) => p.name === who.name);
  const teamLead = named(me?.reportsTo) ?? named(ctx.personas.find((r) => r.id === "leader")?.who.name);
  if (teamLead) return { lead: teamLead, leadIs: "lead" };
  const routeDesk = route ? named(route.owner.name) ?? named(route.owner.role) : null;
  if (routeDesk) return { lead: routeDesk, leadIs: "route" };
  return { lead: "Triage desk", leadIs: "triage" }; // eslint-disable-line -- stored as the case assignee: data, not display text
}

// Was it raised before: a known problem it looks like, and a case that reads like it.
function raisedBefore(title: string, full: string, ctx: EvalContext, brain: BrainProposal | null): Pick<Evaluation, "similar" | "sameAs"> {
  if (brain) {
    return {
      similar: ctx.problems.find((p) => p.id === brain.sameAs) ?? null,
      sameAs: ctx.cases.find((c) => c.id !== undefined && c.id === brain.sameAs) ?? null,
    };
  }
  return {
    similar: closest(full, ctx.problems, (p) => p.title + " " + p.sub),
    sameAs: closest(full, ctx.cases.filter((c) => c.title !== title), (c) => c.title),
  };
}

const SEP = " · ";

function readDetail(t: Say, input: EvalInput, full: string): string {
  const read = t("structure.evalReadDetail", { words: words(full).length, who: input.who.handle ?? input.who.name, line: input.who.line });
  return input.attachments ? [read, t("structure.evalReadScreenshots", { count: input.attachments })].join(SEP) : read;
}

function orgDetail(t: Say, ctx: EvalContext, { lead, route }: Findings, brain: BrainProposal | null): string {
  const leadRow = ctx.people.find((p) => p.name === lead);
  const leads = leadRow ? t("structure.evalOrgLeadsRole", { lead, role: leadRow.role }) : t("structure.evalOrgLeads", { lead });
  const owns = route ? t("structure.evalOrgOwns", { owner: route.owner.name, type: route.type }) : t("structure.evalOrgNoMatch");
  return [leads, owns, ...(brain?.reason ? [brain.reason] : [])].join(SEP);
}

function budgetDetail(t: Say, ctx: EvalContext, full: string): string {
  if (!/€|spend|buy|order|purchase|budget|cost|invoice/.test(full.toLowerCase())) return t("structure.evalBudgetNone");
  return t("structure.evalBudgetSpend", { rule: ctx.spend ? ctx.spend.text : t("structure.evalBudgetNoRule") });
}

function historyDetail(t: Say, { sameAs, similar }: Findings): string {
  if (sameAs) {
    const when = sameAs.age === 0 ? t("structure.evalHistoryToday") : t("structure.evalHistoryDaysAgo", { age: sameAs.age });
    return t(sameAs.open ? "structure.evalHistorySameOpen" : "structure.evalHistorySame", { title: sameAs.title, from: sameAs.from, when });
  }
  if (similar) return t("structure.evalHistoryLooks", { title: similar.title, people: similar.people, age: similar.age });
  return t("structure.evalHistoryNone");
}

function affectedDetail(t: Say, affected: readonly string[]): string {
  if (!affected.length) return t("structure.evalAffectedNone");
  return t("structure.evalAffectedList", { names: affected.join(", "), total: affected.length + 1 });
}

/** What NextUp checked, one step per fact, in the order the page plays them. */
function stepsOf(t: Say, input: EvalInput, ctx: EvalContext, found: Findings, brain: BrainProposal | null): EvalStep[] {
  const { full, goal, score, lead, passesTo } = found;
  const parts = score.parts.map((p) => p.label.toLowerCase()).join(", ") || t("structure.evalWorthBase");
  const days = ctx.promiseDays;
  return [
    {
      id: "read", title: t(input.kind === "idea" ? "structure.evalReadTitleIdea" : "structure.evalReadTitleProblem"),
      detail: readDetail(t, input, full),
    },
    { id: "org", title: t("structure.evalOrgTitle"), detail: orgDetail(t, ctx, found, brain) },
    {
      id: "goals", title: t("structure.evalGoalsTitle"),
      detail: goal ? t("structure.evalGoalsServes", { goal: goal.goal }) : t("structure.evalGoalsNone"),
    },
    { id: "budget", title: t("structure.evalBudgetTitle"), detail: budgetDetail(t, ctx, full) },
    { id: "history", title: t("structure.evalHistoryTitle"), detail: historyDetail(t, found) },
    { id: "affected", title: t("structure.evalAffectedTitle"), detail: affectedDetail(t, input.affected) },
    { id: "worth", title: t("structure.evalWorthTitle"), detail: t("structure.evalWorthDetail", { score: score.value, parts }) },
    {
      id: "route", title: t("structure.evalRouteTitle"),
      detail: passesTo ? t("structure.evalRoutePasses", { lead, next: passesTo, days }) : t("structure.evalRouteDetail", { lead, days }),
    },
  ];
}

/** The "raised before?" answer is kept: the case it looked like, and the brain's related case when it is a known one. */
function proposalOf(ctx: EvalContext, { route, confidence, sameAs }: Findings, brain: BrainProposal | null): CaseProposal {
  const routed = { routeId: route?.id ?? null, confidence };
  return {
    ...(brain ? { ...brain.proposal, ...routed } : { ...routed, source: "keywords" as const, version: ROUTER_VERSION }),
    sameAs: sameAs?.id ?? null,
    related: brain?.related && ctx.cases.some((k) => k.id === brain.related) ? [brain.related] : [],
  };
}

// `brain`: the language model's proposal (features/routing/brain), when the stack has one and it
// answered in time. It replaces the keyword row and the "raised before?" match; without it both
// come from the keywords, as before.
export function evaluate(input: EvalInput, ctx: EvalContext, brain: BrainProposal | null = null, locale: Locale = DEFAULT_LOCALE): Evaluation {
  const t: Say = (key, params) => translate(locale, key, params);
  const title = input.text.trim();
  const body = (input.context ?? "").trim();
  const full = body ? title + " " + body : title; // the one line is the title; the optional context only helps the matching
  const { affected, attachments } = input;
  const { route, confidence } = proposedRoute(full, ctx, brain);
  const routeId = route?.id ?? null;
  const desk = firstDesk(input.who, ctx, route);
  const goal = goalOf(full, ctx.goals);
  // Scored exactly as the dashboard will score the stored case: the goal it serves is kept as its upside.
  const upside = goal ? goal.goal : "";
  const facts = { routeId, upside, body: "", age: 0, open: true, affected: affected.length, evidence: attachments };
  const score = scoreCase({ ...facts, routeSource: brain ? "llm" : "keywords" }, ctx.promiseDays, t);
  const passesTo = route && route.owner.name !== desk.lead ? route.owner.name : null;
  const { similar, sameAs } = raisedBefore(title, full, ctx, brain);
  const found: Findings = { full, goal, route, confidence, ...desk, passesTo, similar, sameAs, score };
  return {
    steps: stepsOf(t, input, ctx, found, brain), route, confidence, ...desk, passesTo, similar, sameAs, score,
    payload: {
      kind: input.kind, title, body, upside, routeId, assignee: desk.lead, fromDept: input.who.line, reason: route ? "triage" : "not responsible",
      affected, attachments, proposal: proposalOf(ctx, found, brain),
      ...(input.visibility ? { visibility: input.visibility } : {}), ...(input.visibility === "custom" ? { seenBy: input.seenBy ?? [] } : {}),
    },
  };
}
