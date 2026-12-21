// The demo's ideas board: idea.cosigned, idea.uncosigned, idea.asked, idea.approved and idea.funded.
import type { Handler } from "./context";

const cosigned: Handler = (ctx, { ev, d, target, uid }) => {
  const i = ctx.ideas[target];
  if (!i) return;
  // By user id; an event without one adds a co-signer nobody can remove again.
  if (uid === null || !i.cosigners.some((x) => x.userId === uid)) i.cosigners.push({ name: ev.actor, userId: uid, day: d });
};

const uncosigned: Handler = (ctx, { target, uid }) => {
  const i = ctx.ideas[target];
  if (!i) return;
  if (uid !== null) i.cosigners = i.cosigners.filter((x) => x.userId !== uid);
};

const asked: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const i = ctx.ideas[target];
  if (!i) return;
  i.thread.push({ text: pl.text ?? "", by: ev.actor, byUserId: uid, day: d, answer: null });
};

const approved: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const i = ctx.ideas[target];
  if (!i) return;
  i.approved = { by: ev.actor, byUserId: uid, day: d, note: pl.note ?? "", funded: ev.type === "idea.funded" };
  i.status = "In trial";
  i.wait = 0;
  if (pl.team && pl.team.length) i.team = pl.team.slice();
  const p = ctx.problems[i.problem];
  if (p && p.owner !== "trial") p.owner = "trial";
};

export const IDEA_HANDLERS: [string, Handler][] = [
  ["idea.cosigned", cosigned],
  ["idea.uncosigned", uncosigned],
  ["idea.asked", asked],
  ["idea.approved", approved],
  ["idea.funded", approved],
];
