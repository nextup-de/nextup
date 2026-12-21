// One event into the state being reduced: the project events first (features/projects/reduce), then the overload events, then
// the case and idea handlers by event type. A type with no handler (day.advanced: the day is tracked on the log itself) changes nothing.
import { applyOverload } from "@/features/overload/reduce";
import { applyProjectEvent } from "@/features/projects/reduce";
import type { CaseEvent } from "../events";
import { APPROVAL_HANDLERS } from "./approvals";
import type { Handler, ReduceCtx } from "./context";
import { DECIDE_HANDLERS } from "./decide";
import { DESK_HANDLERS } from "./desk";
import { DISCUSSION_HANDLERS } from "./discussion";
import { IDEA_HANDLERS } from "./ideas";
import { RAISE_HANDLERS } from "./raise";
import { STEP_HANDLERS } from "./steps";

const HANDLERS = new Map<string, Handler>([
  ...RAISE_HANDLERS, ...DECIDE_HANDLERS, ...DISCUSSION_HANDLERS, ...DESK_HANDLERS, ...STEP_HANDLERS, ...APPROVAL_HANDLERS, ...IDEA_HANDLERS,
]);

export function applyEvent(ctx: ReduceCtx, ev: CaseEvent): void {
  if (applyProjectEvent(ctx.book, ev, ctx.rules)) return;
  const pl = ev.payload ?? {};
  const d = ev.day | 0;
  if (applyOverload(ctx.overload, ev, d)) return; // OVL's six events reach no other branch (plan OVL, D16)
  HANDLERS.get(ev.type)?.(ctx, { ev, pl, d, target: ev.target ?? "", uid: ev.actorUserId ?? null });
}
