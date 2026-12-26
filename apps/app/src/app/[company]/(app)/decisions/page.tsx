// The decision log: every yes and no on a case the viewer may open. Read-only.
import { DecisionLog } from "@/components/decisions/DecisionLog";
import type { DecisionFilters, DecisionLine } from "@/features/cases/decision-log";
import { SampleDecisions } from "@/components/decisions/SampleDecisions";
import { getViewerFor } from "@/features/auth/session";
import { clockDay, decisionPeriodOf, periodStart } from "@/features/cases/decision-period";
import { dayFormatter } from "@/features/cases/rows";
import { DEMO_CLOCK, type ClockSpec } from "@/features/clock";
import { flagsFor } from "@/server/flags";
import { companyPrefix } from "@/features/tenant/urls";
import { getLocale, getT } from "@/i18n/server";
import { loadCalendar } from "@/lib/db/calendar";
import { companyByIdOrThrow } from "@/lib/db/companies";
import { userNames } from "@/lib/db/users";
import { loadKnowledge } from "@/lib/db/knowledge";
import { hasDatabase } from "@/lib/db/mode";
import { DECISION_PAGE_SIZE, decisionLog, type DecisionFilter } from "@/lib/db/projections/decisions";
import { visibleTo } from "@/lib/db/projections/visible";

export async function generateMetadata() {
  return { title: (await getT())("decisions.navLabel") };
}

type Params = { period?: string; answer?: string; project?: string; q?: string; page?: string };

export default async function DecisionsPage({ params, searchParams }: { params: Promise<{ company: string }>; searchParams: Promise<Params> }) {
  const { company } = await params;
  const [sp, t, locale, flags] = await Promise.all([searchParams, getT(), getLocale(), flagsFor(company)]);
  const filters: DecisionFilters = {
    period: decisionPeriodOf(sp.period),
    answer: sp.answer === "yes" || sp.answer === "no" ? sp.answer : "",
    project: flags.projects && (sp.project === "with" || sp.project === "without") ? sp.project : "",
    q: (sp.q ?? "").slice(0, 200),
  };
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  // Links carry the company only where the path does: a one-company stack has none (it gave 404s).
  const prefix = companyPrefix(company);
  const base = { t, base: prefix, page, pageSize: DECISION_PAGE_SIZE, filters, projectsOn: flags.projects };
  // The Demo data switch lives in the browser: with it on, the client shows its own lines instead of these.
  const withSample = (served: React.ReactNode) => (
    <>
      <SampleDecisions base={prefix} page={page} pageSize={DECISION_PAGE_SIZE} filters={filters} projectsOn={flags.projects}>{served}</SampleDecisions>
    </>
  );
  const viewer = hasDatabase() ? await getViewerFor(company) : null;
  if (!viewer) return withSample(<DecisionLog {...base} lines={[]} total={0} filtered={false} />);

  const now = new Date();
  const co = await companyByIdOrThrow(viewer.companyId, { stage: true, demoDay: true });
  const clock: ClockSpec = co.stage === "demo" ? DEMO_CLOCK : { mode: "workdays", calendar: await loadCalendar(viewer.companyId) };
  const today = clockDay(clock, co.demoDay, now);
  const fromDay = periodStart(filters.period, clock, co.demoDay, now);

  const filter: DecisionFilter = {
    ...(fromDay !== undefined ? { fromDay } : {}),
    ...(filters.answer ? { answer: filters.answer } : {}),
    ...(filters.project ? { project: filters.project } : {}),
    ...(filters.q.trim() ? { q: filters.q } : {}),
  };
  const keys = await visibleTo(viewer.companyId, viewer.userId);
  const { rows, total } = await decisionLog(viewer.companyId, keys, filter, page);

  // Display only: role titles and the deciders' names by id.
  const [knowledge, names] = await Promise.all([
    loadKnowledge(viewer.companyId),
    userNames(viewer.companyId, rows.map((r) => r.deciderUserId)),
  ]);
  const roleTitle = new Map(knowledge.roles.map((r) => [r.id, r.title]));
  const fmt = dayFormatter(now, today, locale, clock);

  const lines: DecisionLine[] = rows.map((r) => ({
    caseId: r.caseId, title: r.title, kind: r.kind, dateLabel: fmt(r.day), answer: r.answer, reason: r.reason, note: r.note,
    roleTitle: r.roleId ? roleTitle.get(r.roleId) ?? null : null, roleFormer: r.roleId !== null && !roleTitle.has(r.roleId),
    personName: r.deciderUserId ? names.get(r.deciderUserId) ?? null : null,
    project: r.projectId ? { id: r.projectId, label: r.projectId } : null,
  }));
  const filtered = filters.period !== "all" || filters.answer !== "" || filters.project !== "" || filters.q !== "";
  return withSample(<DecisionLog {...base} lines={lines} total={total} filtered={filtered} />);
}
