// The wait ledger's cases and counts, read off the rows metrics.ts loads. Pure: rows in, no database. The raiser is only an opaque key.
import { createHash } from "node:crypto";
import type { CaseEvent } from "@/features/cases/events";
import type { LedgerCase, LedgerFacts, Period } from "@/features/metrics/types";
import { asRecord } from "@/lib/utils/guards";

export type EventRow = { type: string; day: number; targetId: string | null; payload: unknown };
export type ViewRow = {
  caseId: string; kind: string; status: string; open: boolean; routeId: string | null; assigneeRoleId: string | null; fromUserId: string | null;
  dueDay: number; lastDay: number;
};

/** What a case was answered with, each at its first day. */
type CaseAnswers = {
  response: number | null; reasoned: number | null; escalated: number | null;
  decided: { day: number; yes: boolean; project: boolean; reasoned: boolean } | null;
};

const minOf = (a: number | null, b: number): number => (a === null || b < a ? b : a);
const within = (period: Period) => (day: number) => day >= period.from && day <= period.to;

/** A decision as the ledger counts it. `project`: the yes opened one. */
function decisionOf(payload: unknown) {
  const p = asRecord(payload);
  const yes = p.answer === "yes";
  return {
    yes, no: p.answer === "no",
    project: yes && typeof p.projectId === "string" && p.projectId !== "",
    reasoned: typeof p.reason === "string" && p.reason.trim() !== "",
  };
}

export const asEvent = (e: EventRow): CaseEvent => ({
  id: "", ts: 0, actor: "", type: e.type as CaseEvent["type"], day: e.day, target: e.targetId, payload: asRecord(e.payload) as CaseEvent["payload"],
});

export function raisedDays(raised: readonly EventRow[]): Map<string, number> {
  const days = new Map<string, number>();
  for (const e of raised) if (e.targetId && !days.has(e.targetId)) days.set(e.targetId, e.day);
  return days;
}

/** Per case: its first response, first reasoned answer, first decision, and the first day its deadline moved it on. */
export function caseAnswers({ answers, handed, due }: Record<"answers" | "handed" | "due", readonly EventRow[]>): Map<string, CaseAnswers> {
  const cases = new Map<string, CaseAnswers>();
  const of = (id: string): CaseAnswers => {
    const known = cases.get(id) ?? { response: null, reasoned: null, decided: null, escalated: null };
    cases.set(id, known);
    return known;
  };
  for (const e of answers) {
    if (!e.targetId) continue;
    const a = of(e.targetId);
    a.response = minOf(a.response, e.day);
    if (e.type === "case.asked") continue;
    const { yes, no, project, reasoned } = decisionOf(e.payload);
    if (reasoned) a.reasoned = minOf(a.reasoned, e.day);
    if (!a.decided && (yes || no)) a.decided = { day: e.day, yes, project, reasoned };
  }
  const late = [
    ...handed.filter((e) => asRecord(e.payload).why === "deadline"),
    ...due.filter((e) => asRecord(e.payload).kind === "deadline"),
  ];
  for (const e of late) {
    if (!e.targetId) continue;
    const a = of(e.targetId);
    a.escalated = minOf(a.escalated, e.day);
  }
  return cases;
}

/** How many answers of each kind the company gave in the period. */
export function answerCounts({ answers, handed }: Record<"answers" | "handed", readonly EventRow[]>, period: Period): LedgerFacts["answers"] {
  const counts = { yes: 0, yesProject: 0, question: 0, handed: 0, no: 0 };
  const inPeriod = within(period);
  for (const e of answers) {
    if (!inPeriod(e.day)) continue;
    const { yes, project } = decisionOf(e.payload);
    if (e.type === "case.asked") counts.question++;
    else if (!yes) counts.no++;
    else if (project) counts.yesProject++;
    else counts.yes++;
  }
  counts.handed = handed.filter((e) => inPeriod(e.day)).length;
  return counts;
}

/** What a case's row is joined with. */
type Known = {
  raisedDay: ReadonlyMap<string, number>; answers: ReadonlyMap<string, CaseAnswers>; ownerRole: ReadonlyMap<string, string>;
  unitOfRole: ReadonlyMap<string, string>; seatsOfUser: ReadonlyMap<string, string>; unitOfMember: ReadonlyMap<string, string>;
};

/** Who raised it, without a name: an opaque key and the unit, that of their first seat, else their department's. */
function raiserOf(companyId: string, userId: string | null, k: Known): Pick<LedgerCase, "raiserKey" | "raiserUnitId"> {
  if (!userId) return { raiserKey: null, raiserUnitId: null };
  const seat = k.seatsOfUser.get(userId);
  return {
    raiserKey: createHash("sha256").update(companyId + ":" + userId).digest("hex").slice(0, 16),
    raiserUnitId: (seat ? k.unitOfRole.get(seat) : k.unitOfMember.get(userId)) ?? null,
  };
}

function answerFields(a: CaseAnswers | undefined) {
  const decided = a?.decided ?? null;
  return {
    firstResponseDay: a?.response ?? null,
    firstReasonedAnswerDay: a?.reasoned ?? null,
    decidedDay: decided?.day ?? null,
    decision: decided && (decided.yes ? "yes" as const : "no" as const),
    withProject: decided?.project ?? false,
    reasoned: decided?.reasoned ?? false,
    escalatedDay: a?.escalated ?? null,
  };
}

/** The cases a period reads: every raised one that is open, moved since the period began, or was raised before it ended. */
export function ledgerCases(companyId: string, period: Period, views: readonly ViewRow[], k: Known): LedgerCase[] {
  return views.flatMap((v): LedgerCase[] => {
    const raisedDay = k.raisedDay.get(v.caseId);
    if (raisedDay === undefined || !(v.open || v.lastDay >= period.from || raisedDay <= period.to)) return [];
    // The unit it counts in: the route's owner's, else that of the desk it is on.
    const caseRole = (v.routeId ? k.ownerRole.get(v.routeId) : undefined) ?? v.assigneeRoleId;
    return [{
      caseId: v.caseId, kind: v.kind === "idea" ? "idea" : "problem", status: v.status, open: v.open,
      unitId: caseRole ? k.unitOfRole.get(caseRole) ?? null : null,
      roleId: v.assigneeRoleId, raisedDay, dueDay: v.dueDay, lastDay: v.lastDay,
      ...answerFields(k.answers.get(v.caseId)), ...raiserOf(companyId, v.fromUserId, k),
    }];
  });
}
