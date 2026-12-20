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

export function analysisView(r: RaiseCtx, { lead, team, advice, liveDials, byAi, mine, shownLook }: Inputs) {
  const { t, locale, seed, S, href, who, ev, similar, reading, idea, affected, myFiles, draft, now, overall, parts, shown, gaps, turns } = r;
  const reviewers: Reviewer[] = ev ? [
    // The first desk, and why it is that one: no team lead known sends it to the route's desk, or to triage.
    ((name: string) => ({ initials: initials(name), name, role: t("ideas.pageRoleReceives"),
      why: ev.leadIs === "route" ? t("ideas.pageWhyRouteDesk", { route: ev.route?.type ?? t("ideas.pageThisArea") })
        : ev.leadIs === "triage" ? t("ideas.pageWhyTriage")
        : team ? t("ideas.pageWhyLeadTeam", { team }) : t("ideas.pageWhyLead") }))(ev.leadIs === "triage" ? t("ideas.pageTriageDesk") : ev.lead),
    ...(ev.passesTo && ev.passesTo !== ev.lead ? [{ initials: initials(ev.passesTo), name: ev.passesTo, role: t("ideas.pageRoleInformed"), why: t("ideas.pageWhyPasses", { route: ev.route?.type ?? t("ideas.pageThisArea") }) }] : []),
  ] : [];
  const openCases = S.cases.filter((c) => c.open).length;
  const sources: Source[] = [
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
  const inCase = (id: string) => S.cases.some((c) => c.id === id);
  const simsOf = (r: typeof reading): Similar[] => r ? (r.similar.length
    ? r.similar.map((m) => ({ title: m.title, status: SIM_STATUS[m.status] ? t(SIM_STATUS[m.status]) : m.status || t("ideas.pageSimOpen"), where: t(m.same ? "ideas.pageSimSame" : "ideas.pageSimRelated"), href: inCase(m.id) ? href(ideaPath(m.id)) : null }))
    : [{ title: t("ideas.pageSimNone"), status: "–", where: t("ideas.pageSimChecked", { n: r.checked }), href: null }])
    : similar
    ? [{ title: similar.title, status: t("ideas.pageSimOpen"), where: t("ideas.pageSimRaisedBy"), by: similar.from, href: href(ideaPath(similar.id)) }]
    : [{ title: t("ideas.pageSimNone"), status: "–", where: t("ideas.pageSimSearched", { n: openCases }), href: null }];
  const sims = simsOf(reading);
  const cats = [...new Set([ev?.route?.type, affected[0] ?? t("ideas.pageCatGeneral"), t("ideas.pageCatIdea")].filter((x): x is string => !!x))];
  const rulesPattern = affected.length > 1 ? t("ideas.pagePatternWide", { teams: affected.join(", ") }) : t("ideas.pagePatternAlone");
  const pattern = reading?.pattern ?? rulesPattern;
  // The keyword lookups under each dial: the reading's own notes replace them.
  const noLookups = { value: [], feas: [], cost: [], fit: [], risk: [] };
  const lookups = () => companyRead({
    text: idea.text, lead: ev?.lead ?? lead, myDept: who.line.split(",")[0].trim(), affected, people: seed.people, depts: seed.depts,
    routes: seed.routes, goals: seed.goals, problems: seed.problems, ideas: seed.ideas, initiatives: seed.initiatives, outcomes: seed.outcomes,
    cases: S.cases, promiseDays: seed.promiseDays, spendLimitEur: seed.spend?.limitEur ?? null,
  }, locale);
  const company = reading ? noLookups : lookups();
  const summaryOf = (text: string) => wordsUpTo(text.replace(/\s+/g, " ").trim(), 320) || t("ideas.pageNothingToSummarise");
  const analysis: AnalysisData = { dials: liveDials, company, summary: reading?.summary ?? summaryOf(idea.text || ""), advice, pattern, cats, similar: sims, reviewers, sources, byAi };

  const dials = analysis.dials;
  // The idea as one document: no page of its own any more, it travels with the case (saveRaised in publish).
  const finalDoc = ideaDoc({
    title: mine?.title.trim() || draft?.title || idea.title, author: who.name, team: team || "", receiver: lead,
    date: formatDate(locale, now, "full"),
    advice, overall: reading || parts.some((p) => p.value > 0) ? Math.round(overall) : null,
    description: mine ? mine.description : shown.description,
    context: mine ? [mine.context.trim(), ...mine.prompts.filter((x) => x.label.trim() && x.text.trim()).map((x) => x.label.trim() + ": " + x.text.trim())].filter(Boolean).join("\n") : shown.context, dials,
    company, pattern,
    openTopics: gaps.filter((g) => g.status !== "clear").map((g) => (repeatsAsk(g) ? g.ask : g.label + (g.ask ? ": " + g.ask : ""))),
    similar: sims.filter((m) => m.href).map((m) => ({ title: m.title, status: m.status, by: m.by ?? "" })),
    sources: sources.map((x) => ({ name: x.name, where: x.where })), turns,
  }, locale);

  // The export view (RaiseExport.tsx, from the last look's "Export"): what the author wrote and chose,
  // and NextUp's assessment for when they switch it in.
  const outLook = mine ?? shownLook;
  const exportIdea: ExportIdea = {
    kind: "idea", title: outLook?.title ?? draft?.title ?? idea.title, summary: outLook?.description ?? shown.description, context: outLook?.context ?? shown.context ?? "",
    affected, prompts: outLook?.prompts ?? [], author: who.name, receiver: lead,
    meta: [who.name, affected[0] ?? team, formatDate(locale, now, "full")].filter(Boolean).join(" · "),
  };
  const exportAnalysis: ExportAnalysis = {
    rec: advice.name, why: advice.why, overall: Math.round(overall),
    scores: dials.map((x) => ({ label: x.label, val: x.scored ? String(x.value) : "–" })),
  };
  return { analysis, cats, finalDoc, exportIdea, exportAnalysis };
}
