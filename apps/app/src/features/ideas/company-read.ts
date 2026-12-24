// What NextUp looked up across the company for each analysis dial - the "Checked across the company"
// list under a dial's reasoning (components/ideas/RaiseSheets.tsx): the org chart, the routing map and
// how its desks decided, the company goals, the problems employees have named, the ideas and initiatives
// already in motion, what shipped against its promise and the spend rule. Every line is built here from
// that data, so it names the real desk, person and figure; where a company has no such data yet, the
// line is left out rather than made up. Pure.
import type { Dept, Idea, Initiative, OrgPerson, Outcome, Problem, Route } from "@/features/company/types";
import { closest, goalOf } from "@/features/evaluate";
import { proposeRoute } from "@/features/routing";
import { DEFAULT_LOCALE, translate, type Locale, type MessageKey } from "@/i18n";
import { formatEuro } from "@/i18n/format";
import type { DialKey } from "./raise";

export type CompanyFact = { source: string; text: string };
export type CompanyCase = {
  title: string; from: string; assignee: string; assigneeSeatId?: string | null; routeId: string | null; upside: string; open: boolean; raisedDay: number;
  decided: { answer: "yes" | "no"; day: number } | null;
};
export type CompanyInput = {
  text: string; // the idea as it stands: the first message and every answer
  lead: string; // the author's team lead - where anything raised lands first
  leadSeatId?: string | null; // that lead's seat, for the cases on their desk when no route names one
  myDept: string; // the author's department, by name ("Production")
  affected: readonly string[]; // people and departments named as affected
  people: readonly OrgPerson[];
  depts: readonly Dept[];
  routes: readonly Route[];
  goals: readonly { goal: string; keys: string[] }[];
  problems: readonly Problem[];
  ideas: readonly Idea[];
  initiatives: readonly Initiative[];
  outcomes: readonly Outcome[];
  cases: readonly CompanyCase[];
  promiseDays: number;
  spendLimitEur: number | null;
};

const LAST_DECISIONS = 5; // the last decisions on a desk its record looks at
const TREND: Record<Problem["trend"], MessageKey> = {
  Worsening: "ideas.readTrendWorse",
  Flat: "ideas.readTrendFlat",
  Improving: "ideas.readTrendBetter",
};
// A goal key as a whole word: "mes" is the MES, not the middle of "times".
const says = (text: string, key: string) => new RegExp("\\b" + key.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i").test(text);
const latest = <C extends CompanyCase>(cs: readonly C[]) =>
  cs.flatMap((c) => (c.decided ? [{ c, d: c.decided }] : [])).sort((a, b) => b.d.day - a.d.day).slice(0, LAST_DECISIONS);

type Fact = CompanyFact | null; // null: the company has no such data, the line is left out

/** The small words every line is put together from, in the reader's language. */
function wordsIn(locale: Locale) {
  const t = (key: MessageKey, params?: Record<string, string | number>) => translate(locale, key, params);
  const quote = (text: string) => t("ideas.listQuote", { text });
  const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : xs.slice(0, -1).join(", ") + " " + t("ideas.listAnd") + " " + xs[xs.length - 1]);
  const fact = (source: MessageKey, text: string): CompanyFact => ({ source: t(source), text });
  /** Two initiatives by name and status, then how many more there are. */
  const named = (is: readonly Initiative[]) => {
    const firstTwo = is.slice(0, 2).map((i) => quote(i.name) + " (" + i.status.toLowerCase() + ")");
    return list(is.length > 2 ? [...firstTwo, t("ideas.readMore", { count: is.length - 2 })] : firstTwo);
  };
  return { t, quote, list, fact, named, euro: (n: number) => formatEuro(locale, n) };
}
type Words = ReturnType<typeof wordsIn>;

/** Where the idea lands: the desk its route names, and the departments it touches (the author's, those named as affected and the desk's own). */
function landingOf(x: CompanyInput) {
  const route = proposeRoute(x.text, x.routes);
  const deskDept = route ? x.depts.find((d) => d.id === route.owner.dept) : undefined;
  const byName = [x.myDept, ...x.affected].map((n) => x.depts.find((d) => d.name === n));
  const touched = [...byName, deskDept].filter((d, i, all): d is Dept => !!d && all.findIndex((o) => o?.id === d.id) === i);
  return { route, deskDept, touched };
}
type Landing = ReturnType<typeof landingOf>;

const live = (i: Initiative) => i.status !== "Shipped";

export function companyRead(x: CompanyInput, locale: Locale = DEFAULT_LOCALE): Record<DialKey, CompanyFact[]> {
  const w = wordsIn(locale);
  const landing = landingOf(x);
  const keep = (facts: Fact[]) => facts.filter((f): f is CompanyFact => !!f);
  return {
    value: keep([painFact(x, w, landing.touched), reachFact(w, landing.touched), outcomeFact(x, w)]),
    feas: keep([routingFact(x, w, landing), deskFact(x, w, landing), busyFact(x, w, landing)]),
    cost: keep([spendFact(x, w), cfoFact(x, w), comparableFact(x, w)]),
    fit: keep(fitFacts(x, w)),
    risk: keep([decisionsFact(x, w, landing), keptFact(x, w), firstToFeelFact(x, w, landing.touched)]),
  };
}

// ── Value: is the pain real, and how far does it reach ──

/** The named problem closest to the idea, else the biggest one where it lands. */
function painFact(x: CompanyInput, { t, quote, list, fact }: Words, touched: Dept[]): Fact {
  const problem = closest(x.text, x.problems, (p) => p.title + " " + p.sub);
  if (problem) {
    return fact("ideas.readSrcProblems", t(problem.timeLost !== "—" ? "ideas.readProblemLost" : "ideas.readProblem", {
      people: t("ideas.readPersons", { count: problem.people }), depts: t("ideas.readDepts", { count: problem.depts.length }),
      title: quote(problem.title), trend: t(TREND[problem.trend]), time: problem.timeLost,
    }));
  }
  const felt = x.problems.filter((p) => touched.some((d) => p.depts.includes(d.id))).sort((a, b) => b.people - a.people);
  if (!felt.length) return null;
  return fact("ideas.readSrcProblems", t("ideas.readFelt", {
    depts: list(touched.map((d) => d.name)), problems: t("ideas.readProblems", { count: felt.length }), title: quote(felt[0].title), people: felt[0].people,
  }));
}

function reachFact({ t, list, fact }: Words, touched: Dept[]): Fact {
  if (!touched.length) return null;
  if (touched.length === 1) return fact("ideas.readSrcOrg", t("ideas.readOrgOne", { dept: touched[0].name, people: touched[0].people }));
  const depts = list(touched.map((d) => d.name + " (" + d.people + ")"));
  return fact("ideas.readSrcOrg", t("ideas.readOrgMany", { depts, total: touched.reduce((n, d) => n + d.people, 0) }));
}

function outcomeFact(x: CompanyInput, { t, quote, fact }: Words): Fact {
  const outcome = closest(x.text, x.outcomes, (o) => o.title);
  if (!outcome) return null;
  return fact("ideas.readSrcOutcomes", t("ideas.readOutcome", { title: quote(outcome.title), promised: outcome.promised, actual: outcome.actual }));
}

// ── Feasibility: who decides, how they decide, how loaded they are ──

function routingFact(x: CompanyInput, { t, quote, fact }: Words, { route }: Landing): Fact {
  if (route) {
    const { name: owner, role } = route.owner;
    return fact("ideas.readSrcRouting", t("ideas.readRoute", { type: quote(route.type), owner, role, deputy: route.deputy, wait: route.wait }));
  }
  return x.routes.length ? fact("ideas.readSrcRouting", t("ideas.readNoRoute", { count: x.routes.length, lead: x.lead })) : null;
}

/** How the desk it lands on decided lately, and what is open there: the route's owner, else the author's team lead. */
function deskFact(x: CompanyInput, { t, fact }: Words, { route }: Landing): Fact {
  const desk = route?.owner.name ?? x.lead;
  const seatId = (route ? route.ownerSeatId : x.leadSeatId) ?? null;
  const onDesk = seatId === null ? [] : x.cases.filter((c) => c.assigneeSeatId === seatId);
  const openNow = onDesk.filter((c) => c.open).length;
  const decided = latest(onDesk);
  if (decided.length) {
    const onTime = decided.filter(({ c, d }) => d.day - c.raisedDay <= x.promiseDays).length;
    return fact("ideas.readSrcCases", t("ideas.readDecided", { desk, onTime, total: decided.length, days: x.promiseDays, count: openNow }));
  }
  return openNow ? fact("ideas.readSrcCases", t("ideas.readDeskOpen", { desk, count: openNow })) : null;
}

function busyFact(x: CompanyInput, { t, fact, named }: Words, { deskDept }: Landing): Fact {
  if (!deskDept) return null;
  const busy = x.initiatives.filter((i) => live(i) && i.depts.includes(deskDept.id));
  if (!busy.length) return null;
  return fact("ideas.readSrcInitiatives", t("ideas.readBusy", { dept: deskDept.name, count: busy.length, named: named(busy) }));
}

// ── Cost: what the team may spend, who signs above it, what comparable ideas cost ──

function spendFact(x: CompanyInput, { t, fact, euro }: Words): Fact {
  return x.spendLimitEur !== null ? fact("ideas.readSrcSpend", t("ideas.readSpend", { limit: euro(x.spendLimitEur) })) : null;
}

function cfoFact(x: CompanyInput, { t, quote, fact }: Words): Fact {
  const cfo = x.people.find((p) => /\bCFO\b/.test(p.role));
  if (!cfo) return null;
  const waiting = x.initiatives.find((i) => live(i) && i.stuckOn?.name === cfo.name);
  const initiative = waiting ? quote(waiting.name) : "";
  return fact("ideas.readSrcOrg", t(waiting ? "ideas.readCfoWaiting" : "ideas.readCfo", { name: cfo.name, role: cfo.role, initiative }));
}

function comparableFact(x: CompanyInput, { t, quote, fact }: Words): Fact {
  const idea = closest(x.text, x.ideas, (i) => i.title + " " + i.rationale);
  if (idea) return fact("ideas.readSrcBoard", t("ideas.readIdea", { title: quote(idea.title), effort: idea.effort, upside: idea.upside }));
  return x.ideas.length ? fact("ideas.readSrcBoard", t("ideas.readNoIdea", { count: x.ideas.length })) : null;
}

// ── Fit: which goal, and what else already pulls on it ──

function fitFacts(x: CompanyInput, { t, quote, fact, named }: Words): Fact[] {
  // The goal with the most keyword hits, as the benchmark picks it (benchmarks.ts).
  const goal = goalOf(x.text, x.goals);
  const count = x.goals.length;
  if (!goal) return [fact("ideas.readSrcGoals", t("ideas.readNoGoal", { count }))];
  const sameGoal = x.cases.filter((c) => c.open && c.upside === goal.goal).sort((a, b) => b.raisedDay - a.raisedDay);
  // Work on the same goal so far, what is still running first.
  const moving = x.initiatives.filter((i) => goal.keys.some((k) => says(i.name + " " + i.why, k))).sort((a, b) => Number(live(b)) - Number(live(a)));
  const same = sameGoal.length
    ? t("ideas.readSame", { count: sameGoal.length, title: quote(sameGoal[0].title), from: sameGoal[0].from })
    : t("ideas.readSameNone");
  return [
    fact("ideas.readSrcGoals", t("ideas.readGoal", { count, goal: quote(goal.goal) })),
    fact("ideas.readSrcCases", same),
    moving.length ? fact("ideas.readSrcInitiatives", t("ideas.readMoving", { named: named(moving) })) : null,
  ];
}

// ── Risk: how that desk decides, how promises held, who feels it first ──

function decisionsFact(x: CompanyInput, { t, quote, fact }: Words, { route }: Landing): Fact {
  if (!route) return null;
  const decided = latest(x.cases.filter((c) => c.routeId === route.id));
  if (!decided.length) return fact("ideas.readSrcDecisions", t("ideas.readDecisionsNone"));
  const yes = decided.filter(({ d }) => d.answer === "yes").length;
  const lastNo = decided.find(({ d }) => d.answer === "no");
  const title = lastNo ? quote(lastNo.c.title) : "";
  return fact("ideas.readSrcDecisions", t(lastNo ? "ideas.readDecisionsNo" : "ideas.readDecisions", { yes, total: decided.length, title }));
}

/** How many shipped changes delivered less than promised. */
function keptFact(x: CompanyInput, { t, quote, fact }: Words): Fact {
  const total = x.outcomes.length;
  if (!total) return null;
  const short = x.outcomes.filter((o) => o.verdict === "Short");
  if (!short.length) return fact("ideas.readSrcOutcomes", t("ideas.readAllKept", { total }));
  const { title, promised, actual } = short[0];
  return fact("ideas.readSrcOutcomes", t("ideas.readShort", { count: short.length, total, title: quote(title), promised, actual }));
}

function firstToFeelFact(x: CompanyInput, { t, list, fact }: Words, touched: Dept[]): Fact {
  // A department's head: its person who reports to someone outside it (or to nobody).
  const deptOf = (name: string | null) => x.people.find((r) => r.name === name)?.dept;
  const headOf = (id: string) => x.people.find((p) => p.dept === id && deptOf(p.reportsTo) !== id);
  const heads = touched.map((d) => headOf(d.id)).filter((p): p is OrgPerson => !!p);
  return heads.length ? fact("ideas.readSrcOrg", t("ideas.readFirst", { list: list(heads.map((p) => p.name + " (" + p.role + ")")) })) : null;
}
