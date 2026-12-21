// Who holds the case and what became of it after the yes: case.handed, case.override, case.building, case.shipped.
import { byClock } from "@/features/clock/actor";
import { endReview, roleOfSeat, routeOf, type Handler } from "./context";

const handed: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const c = ctx.cases[target];
  // A pass on an asked case is ignored, unless it says the open question stays open for the new holder (plan NOR, D13).
  const keeps = pl.keepsQuestion === true;
  if (!c || !(c.status === "open" || c.status === "discussion" || (c.status === "asked" && keeps)) || !pl.to) return;
  if (c.read === null) c.read = d;
  const toSeat = pl.toRoleHolderId ?? null;
  c.handed.push({ from: ev.actor, fromUserId: uid, to: pl.to, toSeatId: toSeat, why: pl.why ?? "", day: d, fromSeatId: c.assigneeSeatId, back: pl.back === true, up: pl.up === true });
  // The people's passes only: not the clock's, not a system actor's. Managers count too (the reducer knows no app roles).
  if (uid !== null && !byClock(ev) && !ev.actor.startsWith("system:")) c.passes += 1;
  c.assignee = pl.to;
  c.assigneeSeatId = toSeat;
  c.assigneeRoleId = roleOfSeat(ctx, toSeat);
  endReview(c);
  // The case's route moves with the pass; the new desk gets at least the date the writer asked for (Q4.9, Q4.10).
  if (typeof pl.routeId === "string" && routeOf(ctx, pl.routeId) !== null) c.routeId = pl.routeId;
  if (Number.isInteger(pl.dueDay)) c.dueFloor = Math.max(c.dueFloor ?? -Infinity, pl.dueDay as number);
  c.history.push(ev);
};

const override: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const c = ctx.cases[target];
  if (!c || !pl.chosen) return;
  const chosen = routeOf(ctx, pl.chosen);
  c.override = { proposed: pl.proposed ?? c.routeId, chosen: pl.chosen, day: d, by: ev.actor, byUserId: uid };
  if (chosen) {
    c.routeId = chosen.id; c.assignee = chosen.owner.name;
    c.assigneeSeatId = chosen.ownerSeatId ?? null; c.assigneeRoleId = roleOfSeat(ctx, c.assigneeSeatId);
  }
  endReview(c);
  c.history.push(ev);
};

const building: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const c = ctx.cases[target];
  if (!c) return;
  c.building = { day: d, days: pl.days ?? 30, expected: pl.expected ?? "", by: ev.actor, byUserId: uid };
  c.status = "building";
  c.history.push(ev);
};

const shipped: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const c = ctx.cases[target];
  if (!c) return;
  c.shipped = { day: d, outcome: pl.outcome ?? "", outcomeNote: pl.outcomeNote ?? "", by: ev.actor, byUserId: uid };
  c.status = "shipped";
  c.history.push(ev);
};

export const DESK_HANDLERS: [string, Handler][] = [
  ["case.handed", handed],
  ["case.override", override],
  ["case.building", building],
  ["case.shipped", shipped],
];
