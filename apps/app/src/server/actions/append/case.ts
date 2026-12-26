// The case area's hook of the append action: case checks are written here; server/actions/events.ts is closed.
// What the server decides about a person's pass and second look, whatever the client sent (the destination of Not mine and
// Send up, the route and the date floor of a pass, the desk of a second look), and the link of a no that says Already solved or in work.
// A raise keeps the case it looked like, the cases related to it and the case it follows up only when they are the
// person's to see; a merge and a link name a second case the person must be able to open, and the note of a merge is cut; a case that
// another case was merged into is not merged on itself.
// Its parts: case-raise.ts, case-second.ts (merge and link) and, for what they ask the database, case-deps.ts.
// It runs before mayAppend, which then checks the stamped payload against the same state.
import { approverName } from "@/features/approvals/approvers";
import type { ReducedCase } from "@/features/cases/reducer";
import { stampNor, type SeatAboveFn } from "@/features/cases/stamp";
import { seatAbove } from "@/features/knowledge";
import { getDb } from "@/lib/db/client";
import { loadKnowledge } from "@/lib/db/knowledge";
import { YES_TYPES } from "@/lib/db/log-walk";
import { loadCaseFor, type LogViewer } from "@/lib/db/viewer-log";
import { dbDeps, viewerOf, type CaseAppendDeps } from "./case-deps";
import { prepareRaise } from "./case-raise";
import { prepareSecondCase } from "./case-second";
import { refuse, type AppendCtx, type AppendHook } from "./shared";

/** The case events whose payload the server stamps. */
const STAMPED: readonly string[] = ["case.handed", "case.appealed", "case.appeal.decided", "case.reopened"];

/**
 * May this viewer link to `id` as the case or project that already covers an idea? Only a target of this company that they may open:
 * a missing id, another company's and a private case all answer the same, so the answer never shows that one exists (VIS).
 * A project is reached through the case whose yes opened it.
 */
async function mayLinkTo(companyId: string, viewer: LogViewer, id: string): Promise<boolean> {
  if (await loadCaseFor(companyId, viewer, id)) return true;
  const yes = await getDb().caseEvent.findFirst({
    where: { companyId, type: "case.decided", payload: { path: ["projectId"], equals: id } },
    orderBy: { seq: "asc" },
    select: { targetId: true },
  });
  return yes?.targetId ? (await loadCaseFor(companyId, viewer, yes.targetId)) !== null : false;
}

/** Already solved or in work: the link is the viewer's to see, checked against the database, not the slice of the log in `state`. */
async function prepareDuplicate(c: AppendCtx): Promise<AppendHook> {
  const link = c.payload.duplicateOf;
  const wellFormed = typeof link === "string" && link.length >= 1 && link.length <= 64 && link !== c.target;
  if (!wellFormed || !(await mayLinkTo(c.companyId, viewerOf(c), link))) return refuse(c, "cases.permDuplicateTarget");
  return { ok: true, payload: c.payload };
}

/**
 * A step before the desk's yes (30 Nov 2026): a question always goes to the raiser, and an approval names its person by their seat,
 * whatever the client sent. mayAppend then checks the stamped payload.
 */
function prepareStep(c: AppendCtx, kase: ReducedCase): AppendHook {
  const payload = { ...c.payload };
  if (payload.stepKind === "ask") {
    payload.toUserId = kase.fromUserId;
    payload.to = kase.from;
  } else if (payload.stepKind === "approval" && typeof payload.toUserId === "string") {
    const name = approverName(c.state.seats, payload.toUserId);
    if (name) payload.to = name;
  }
  return { ok: true, payload };
}

async function prepareStamped(c: AppendCtx, kase: ReducedCase): Promise<AppendHook> {
  const knowledge = await loadKnowledge(c.companyId);
  const above: SeatAboveFn = (roleId, skip) => {
    const seat = seatAbove(knowledge, roleId, skip);
    return seat ? { id: seat.id, label: seat.name } : null;
  };
  const payload = stampNor(c.type, c.payload, kase, c.state, above);
  // A send-up needs a seat above the desk: nobody there, and the person is told to ask a manager.
  if (c.type === "case.handed" && payload.up === true && typeof payload.toRoleHolderId !== "string") return refuse(c, "cases.permNoAbove");
  return { ok: true, payload };
}

/**
 * An id somebody sends opens nothing by itself. A case is not raised under a project's id, a yes does not name a case or an idea as its
 * project, and only a yes carries a projectId at all. `state` holds both ids: the action loads the log around the target and the
 * project the event names.
 */
function checkIds(c: AppendCtx): AppendHook {
  if (c.type === "case.raised" && c.state.projects.some((p) => p.id === c.target)) return refuse(c, "cases.permCaseExists");
  const { projectId, ...rest } = c.payload;
  if (projectId === undefined) return { ok: true, payload: c.payload };
  if (!YES_TYPES.includes(c.type)) return { ok: true, payload: rest };
  const taken = c.state.cases.some((x) => x.id === projectId) || c.state.ideas.some((x) => x.id === projectId);
  return taken ? refuse(c, "cases.permProjectId") : { ok: true, payload: c.payload };
}

export async function prepareCaseAppend(ctx: AppendCtx, deps: CaseAppendDeps = dbDeps): Promise<AppendHook> {
  const ids = checkIds(ctx);
  if (!ids.ok) return ids;
  const c = { ...ctx, payload: ids.payload };
  if (c.type === "case.raised") return prepareRaise(c, deps);
  if (c.type === "case.merged" || c.type === "case.linked") return prepareSecondCase(c, deps);
  if (c.type === "case.decided" && c.payload.answer === "no" && c.payload.category === "duplicate") return prepareDuplicate(c);
  const kase = c.target ? c.state.cases.find((x) => x.id === c.target) : undefined;
  if (c.type === "case.step.added" && kase) return prepareStep(c, kase);
  if (STAMPED.includes(c.type) && kase) return prepareStamped(c, kase);
  return { ok: true, payload: c.payload };
}
