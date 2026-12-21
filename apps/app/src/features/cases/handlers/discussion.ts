// Talking a case through before the answer: case.discussion, case.invited, case.checkin, case.invite.declined, and the desk's
// question to the raiser: case.asked, case.answered, case.unanswered.
import { byClock } from "@/features/clock/actor";
import type { Handler } from "./context";

const uniq = (names: readonly string[]): string[] => [...new Set(names.map((n) => n.trim()).filter(Boolean))];
const uniqIds = (ids: readonly string[]): string[] => [...new Set(ids.filter(Boolean))];

const discussion: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const c = ctx.cases[target];
  if (!c || c.status !== "open" || c.discussion) return;
  if (c.read === null) c.read = d;
  c.discussion = {
    startedDay: d, by: ev.actor, byUserId: uid, invited: uniq(pl.invited ?? []), invitedUserIds: uniqIds(pl.invitedUserIds ?? []), missing: pl.missing ?? "", rounds: [],
    round: 1, ready: false, lastDay: 0, declinedUserIds: [],
  };
  c.status = "discussion";
  c.history.push(ev);
};

const invited: Handler = (ctx, { ev, pl, target }) => {
  const c = ctx.cases[target];
  if (!c || c.status !== "discussion" || !c.discussion) return;
  c.discussion.invited = uniq(c.discussion.invited.concat(pl.invited ?? []));
  c.discussion.invitedUserIds = uniqIds(c.discussion.invitedUserIds.concat(pl.invitedUserIds ?? []));
  c.history.push(ev);
};

const checkin: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const c = ctx.cases[target];
  if (!c || c.status !== "discussion" || !c.discussion || c.discussion.ready) return;
  const next = pl.next === "decide" ? "decide" : "round";
  c.discussion.rounds.push({ round: c.discussion.rounds.length + 1, day: d, by: ev.actor, byUserId: uid, next, open: (pl.open ?? []).slice(0, 12), note: pl.note ?? "" });
  if (next === "decide") c.discussion.ready = true;
  c.history.push(ev);
};

const inviteDeclined: Handler = (ctx, { ev, target, uid }) => {
  // An invitee says the discussion is not for them (D14): off the list.
  const c = ctx.cases[target];
  if (!c || c.status !== "discussion" || !c.discussion || uid === null || !c.discussion.invitedUserIds.includes(uid)) return;
  if (!c.discussion.declinedUserIds.includes(uid)) c.discussion.declinedUserIds.push(uid);
  c.history.push(ev);
};

const asked: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const c = ctx.cases[target];
  if (!c || c.status !== "open") return;
  if (c.read === null) c.read = d;
  c.question = { text: pl.text ?? "", by: ev.actor, byUserId: uid, day: d, answer: null, unanswered: null };
  // The clock never forwards a review while the case waits on the raiser (D14).
  if (c.review !== null && c.review.state === "pending") c.review = { ...c.review, waitsOn: "raiser" };
  c.status = "asked";
  c.pausedSince = d;
  c.history.push(ev);
};

const answered: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const c = ctx.cases[target];
  if (!c || c.status !== "asked" || !c.question) return;
  c.question.answer = { text: pl.text ?? "", by: ev.actor, byUserId: uid, day: d };
  if (c.review !== null && c.review.state === "pending") c.review = { ...c.review, forwardFrom: Math.max(c.review.dueDay, d + 1), waitsOn: null };
  c.pausedDays += d - (c.pausedSince ?? d);
  c.pausedSince = null;
  c.status = "open";
  c.history.push(ev);
};

const unanswered: Handler = (ctx, { ev, d, target }) => {
  // The clock's own event (as its hand-overs, FX8): nobody else may end a question without an answer.
  const c = ctx.cases[target];
  if (!c || c.status !== "asked" || !c.question || !byClock(ev)) return;
  c.question.unanswered = d;
  if (c.review !== null && c.review.state === "pending") c.review = { ...c.review, forwardFrom: Math.max(c.review.dueDay, d + 1), waitsOn: null };
  c.pausedDays += d - (c.pausedSince ?? d);
  c.pausedSince = null;
  c.status = "open";
  c.history.push(ev);
};

export const DISCUSSION_HANDLERS: [string, Handler][] = [
  ["case.discussion", discussion],
  ["case.invited", invited],
  ["case.checkin", checkin],
  ["case.invite.declined", inviteDeclined],
  ["case.asked", asked],
  ["case.answered", answered],
  ["case.unanswered", unanswered],
];
