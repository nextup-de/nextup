// The approval area's hook of the append action: the server's stamps and checks for the
// four approval events on the generic path. A raise's review and cost need no more than a stamp; 'Yes, if approved' (case.provisional) gets the steps the
// server computes, never the client's (approval-run.ts); the answers (case.approval) do not come this way at all: server/actions/approvals.ts settles
// them. Pure: the state and the seed come in through the context, nothing here reads the database. server/actions/events.ts is closed.
import { seatsOfRole } from "@/features/auth/identity";
import type { EventPayload } from "@/features/cases/events";
import type { ReducedCase } from "@/features/cases/reducer";
import { prepareRun } from "./approval-run";
import { refuse, type AppendCtx, type AppendHook } from "./shared";

export async function prepareApprovalAppend(c: AppendCtx): Promise<AppendHook> {
  const kase = c.target ? c.state.cases.find((x) => x.id === c.target) : undefined;
  switch (c.type) {
    // An answer is written only by the settle operation, in the same transaction as its decision.
    case "case.approval": return refuse(c, "approvals.permApprovalVia");
    case "case.costed": return { ok: true, payload: wholeEuros(c.payload) };
    case "case.reviewed": return kase ? prepareForward(c, kase) : { ok: true, payload: c.payload };
    case "case.provisional": return kase ? prepareRun(c, kase) : { ok: true, payload: c.payload };
    default: return { ok: true, payload: c.payload };
  }
}

/** The cost is a whole number of euros: rounded down, the range is mayAppend's. */
const wholeEuros = (payload: EventPayload): EventPayload =>
  (typeof payload.eur === "number" && Number.isFinite(payload.eur) ? { ...payload, eur: Math.floor(payload.eur) } : payload);

/**
 * A forward goes to the route's owner seat, the server's call; a route nobody owns has no seat to forward to. The label of the desk is the seat's.
 */
function prepareForward(c: AppendCtx, kase: ReducedCase): AppendHook {
  const routeId = typeof c.payload.routeId === "string" ? c.payload.routeId : kase.routeId;
  const route = c.state.routes.find((r) => r.id === routeId);
  if (!route) return refuse(c, "cases.permOverrideRoute");
  const heldSeat = route.ownerRoleId ? seatsOfRole(c.state.seats, route.ownerRoleId).find((s) => s.userId !== null)?.id : undefined;
  const seat = heldSeat ?? route.ownerSeatId ?? null;
  if (seat === null) return refuse(c, "cases.permOverrideRoute");
  const { to: _to, ...rest } = c.payload; // eslint-disable-line @typescript-eslint/no-unused-vars -- the label is the seat's, not the client's
  return { ok: true, payload: { ...rest, routeId: route.id, toRoleHolderId: seat } };
}
