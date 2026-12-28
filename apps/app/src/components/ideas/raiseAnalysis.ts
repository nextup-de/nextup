// The raise page's analysis (RaiseSheets.tsx), the idea as one document for the case, and the export
// (RaiseExport.tsx): who receives it, what was read, similar items, the company's lookups. Pure.
import { companyRead } from "@/features/ideas/company-read";
import type { ExportAnalysis, ExportIdea } from "@/features/ideas/export";
import { ideaDoc } from "@/features/ideas/finalize";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n";
import { initials, type Advice, type Dial } from "@/features/ideas/raise";
import { ideaPath } from "@/features/ideas/page-path";
import { wordsUpTo } from "@/lib/utils/text";
import type { Look } from "./PublishPreview";
import { repeatsAsk } from "./raisePage";
import type { AnalysisData, Reviewer, Similar, Source } from "./RaiseSheets";
import type { RaiseCtx } from "./useRaisePage";

// An earlier item's status as the reading carries it (the case's own word, or "known problem"), in the page's language.
const SIM_STATUS: Record<string, MessageKey> = { open: "ideas.pageSimOpen", discussion: "ideas.pageSimDiscussion", decided: "ideas.pageSimDecided", asked: "ideas.pageSimAsked", building: "ideas.pageSimBuilding", shipped: "ideas.pageSimShipped", "known problem": "ideas.pageSimProblem" };

type Inputs = { lead: string; team: string; advice: Advice; liveDials: Dial[]; byAi: boolean; mine: Look | null; shownLook: Look | null };

/** Who receives the idea, and who hears of it when it passes on. */
function reviewersOf({ t, ev }: RaiseCtx, team: string): Reviewer[] {
  if (!ev) return [];
  const route = ev.route?.type ?? t("ideas.pageThisArea");
  // The first desk, and why it is that one: no team lead known sends it to the route's desk, or to triage.
  const first = ev.leadIs === "triage" ? t("ideas.pageTriageDesk") : ev.lead;
  const why = ev.leadIs === "route" ? t("ideas.pageWhyRouteDesk", { route })
    : ev.leadIs === "triage" ? t("ideas.pageWhyTriage")
    : team ? t("ideas.pageWhyLeadTeam", { team }) : t("ideas.pageWhyLead");
  const desks: Reviewer[] = [{ initials: initials(first), name: first, role: t("ideas.pageRoleReceives"), why }];
  if (ev.passesTo && ev.passesTo !== ev.lead) desks.push({ initials: initials(ev.passesTo), name: ev.passesTo, role: t("ideas.pageRoleInformed"), why: t("ideas.pageWhyPasses", { route }) });
  return desks;
}

/** What was read for the analysis. */
function sourcesOf({ t, seed, myFiles }: RaiseCtx, openCases: number): Source[] {
  return [
    { name: t("ideas.pageSrcGoals"), where: t("ideas.pageSrcGoalsWhere", { n: seed.goals.length }), ext: "DOC" },
    { name: t("ideas.pageSrcRouting"), where: t("ideas.pageSrcRoutingWhere", { n: seed.routes.length }), ext: "DOC" },
    { name: t("ideas.pageSrcCases"), where: t("ideas.pageSrcCasesWhere", { n: openCases }), ext: "IDEA" },
    // What the dials' "Checked across the company" lines read (features/ideas/company-read.ts), where the company has it.
    ...([
      [t("ideas.pageSrcOrg"), seed.depts.reduce((n, d) => n + d.people, 0), t("ideas.pageSrcOrgWhere", { n: seed.depts.reduce((n, d) => n + d.people, 0), depts: seed.depts.length }), "DOC"],
      [t("ideas.pageSrcProblems"), seed.problems.length, t("ideas.pageSrcProblemsWhere", { n: seed.problems.length }), "DATA"],
      [t("ideas.pageSrcInitiatives"), seed.initiatives.length, t("ideas.pageSrcInitiativesWhere", { n: seed.initiatives.length }), "IDEA"],
      [t("ideas.pageSrcOutcomes"), seed.outcomes.length, t("ideas.pageSrcOutcomesWhere", { n: seed.outcomes.length }), "DATA"],
    ] as const).filter(([, n]) => n > 0).map(([name, , where, ext]) => ({ name, where, ext })),
    ...(myFiles.length ? [{ name: t("ideas.pageSrcEvidence"), where: t("ideas.pageSrcFiles", { count: myFiles.length }), ext: "DATA" as const }] : []),
  ];
}

/** Earlier items like this one: the reading's own, else the closest open case; one line that says so when there is none. */
function similarOf({ t, S, href, reading, similar }: RaiseCtx, openCases: number): Similar[] {
  const none = (where: string): Similar[] => [{ title: t("ideas.pageSimNone"), status: "–", where, href: null }];
  if (reading) {
    if (!reading.similar.length) return none(t("ideas.pageSimChecked", { n: reading.checked }));
    return reading.similar.map((m) => ({
      title: m.title, status: SIM_STATUS[m.status] ? t(SIM_STATUS[m.status]) : m.status || t("ideas.pageSimOpen"),
      where: t(m.same ? "ideas.pageSimSame" : "ideas.pageSimRelated"), href: S.cases.some((c) => c.id === m.id) ? href(ideaPath(m.id)) : null,
    }));
  }
  if (!similar) return none(t("ideas.pageSimSearched", { n: openCases }));
  return [{ title: similar.title, status: t("ideas.pageSimOpen"), where: t("ideas.pageSimRaisedBy"), by: similar.from, href: href(ideaPath(similar.id)) }];
}

/** The keyword lookups under each dial; the reading's own notes replace them. */
function lookupsOf({ locale, seed, S, who, ev, reading, idea, affected }: RaiseCtx, lead: string): AnalysisData["company"] {
  if (reading) return { value: [], feas: [], cost: [], fit: [], risk: [] };
  return companyRead({
    text: idea.text, lead: ev?.lead ?? lead, myDept: who.line.split(",")[0].trim(), affected, people: seed.people, depts: seed.depts,
    routes: seed.routes, goals: seed.goals, problems: seed.problems, ideas: seed.ideas, initiatives: seed.initiatives, outcomes: seed.outcomes,
    cases: S.cases, promiseDays: seed.promiseDays, spendLimitEur: seed.spend?.limitEur ?? null,
  }, locale);
}

/** What the author wrote in the last look, as the document's context. */
const contextOf = (mine: Look): string =>
  [mine.context.trim(), ...mine.prompts.filter((x) => x.label.trim() && x.text.trim()).map((x) => x.label.trim() + ": " + x.text.trim())].filter(Boolean).join("\n");

/** The idea as one document: no page of its own any more, it travels with the case (saveRaised in publish). */
function documentOf(r: RaiseCtx, { lead, team, mine }: Inputs, a: AnalysisData) {
  const { locale, who, draft, idea, now, reading, parts, overall, shown, gaps, turns } = r;
  return ideaDoc({
    title: mine?.title.trim() || draft?.title || idea.title, author: who.name, team: team || "", receiver: lead,
    date: formatDate(locale, now, "full"),
    advice: a.advice, overall: reading || parts.some((p) => p.value > 0) ? Math.round(overall) : null,
    description: mine ? mine.description : shown.description, context: mine ? contextOf(mine) : shown.context,
    dials: a.dials, company: a.company, pattern: a.pattern,
    openTopics: gaps.filter((g) => g.status !== "clear").map((g) => (repeatsAsk(g) ? g.ask : g.label + (g.ask ? ": " + g.ask : ""))),
    similar: a.similar.filter((m) => m.href).map((m) => ({ title: m.title, status: m.status, by: m.by ?? "" })),
    sources: a.sources.map((x) => ({ name: x.name, where: x.where })), turns,
  }, locale);
}

/** The export view (RaiseExport.tsx, from the last look's "Export"): what the author wrote and chose. */
function exportOf({ locale, who, affected, now, draft, idea, shown }: RaiseCtx, { lead, team, mine, shownLook }: Inputs): ExportIdea {
  const look = mine ?? shownLook ?? { title: draft?.title ?? idea.title, description: shown.description, context: shown.context ?? "", prompts: [] };
  return {
    kind: "idea", title: look.title, summary: look.description, context: look.context, prompts: look.prompts,
    affected, author: who.name, receiver: lead,
    meta: [who.name, affected[0] ?? team, formatDate(locale, now, "full")].filter(Boolean).join(" · "),
  };
}

export function analysisView(r: RaiseCtx, inputs: Inputs) {
  const { t, S, ev, reading, idea, affected, overall } = r;
  const { lead, team, advice, liveDials: dials, byAi } = inputs;
  const openCases = S.cases.filter((c) => c.open).length;
  const cats = [...new Set([ev?.route?.type, affected[0] ?? t("ideas.pageCatGeneral"), t("ideas.pageCatIdea")].filter((x): x is string => !!x))];
  const rulesPattern = affected.length > 1 ? t("ideas.pagePatternWide", { teams: affected.join(", ") }) : t("ideas.pagePatternAlone");
  const summaryOf = (text: string) => wordsUpTo(text.replace(/\s+/g, " ").trim(), 320) || t("ideas.pageNothingToSummarise");
  const analysis: AnalysisData = {
    dials, company: lookupsOf(r, lead), summary: reading?.summary ?? summaryOf(idea.text || ""), advice, pattern: reading?.pattern ?? rulesPattern, cats,
    similar: similarOf(r, openCases), reviewers: reviewersOf(r, team), sources: sourcesOf(r, openCases), byAi,
  };
  // NextUp's assessment in the export, for when the author switches it in.
  const exportAnalysis: ExportAnalysis = {
    rec: advice.name, why: advice.why, overall: Math.round(overall),
    scores: dials.map((x) => ({ label: x.label, val: x.scored ? String(x.value) : "–" })),
  };
  return { analysis, cats, finalDoc: documentOf(r, inputs, analysis), exportIdea: exportOf(r, inputs), exportAnalysis };
}
