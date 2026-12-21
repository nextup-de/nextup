// The raise and the facts about it that change no desk: case.raised, case.read, case.revised, case.linked, case.merged,
// case.followed / case.unfollowed and case.folder.
import { byFolderJob } from "@/features/files/folder-actor";
import { endReview, freshCase, routeOf, unpause, type Handler } from "./context";

const raised: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const { cases } = ctx;
  const seatId = pl.assigneeRoleHolderId ?? routeOf(ctx, pl.routeId ?? null)?.ownerSeatId ?? null;
  const c = freshCase(ctx, target, { kind: pl.kind === "problem" || pl.kind === "idea" ? pl.kind : undefined, title: pl.title ?? "Untitled", body: pl.body, from: ev.actor, fromUserId: uid, fromDept: pl.fromDept, routeId: pl.routeId, assignee: pl.assignee ?? "Triage desk", raisedDay: d, reason: pl.reason ?? "triage", upside: pl.upside ?? "", seatId }, false);
  // The cases this raise follows up and looked like, when they exist and are not this one (plan SEE, D15, D16).
  const known = (id: unknown): id is string => typeof id === "string" && id !== target && cases[id] !== undefined;
  if (known(pl.follows)) {
    c.follows = pl.follows;
    if (!cases[pl.follows].followedBy.includes(target)) cases[pl.follows].followedBy.push(target);
  }
  if (known(pl.proposal?.sameAs)) c.sameAs = pl.proposal.sameAs;
  c.related = [...new Set((pl.proposal?.related ?? []).filter(known))];
  // A raise the server stamped as reviewed starts a pending review on its seat; without the stamp the case has none (plan GAT, D12, D14).
  if (pl.review === true) {
    const dueDay = Number.isInteger(pl.reviewDueDay) ? (pl.reviewDueDay as number) : d;
    c.review = { state: "pending", seatId, since: d, dueDay, forwardFrom: dueDay, waitsOn: null, auto: false };
  }
  c.history.push(ev);
};

const read: Handler = (ctx, { ev, d, target }) => {
  const c = ctx.cases[target];
  if (!c || c.read !== null) return;
  c.read = d;
  c.history.push(ev);
};

const revised: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const c = ctx.cases[target];
  // An idea that got its yes is its project's Idea page and keeps being written; after a no the raiser changes it to send it again (30 Nov 2026).
  if (!c || c.withdrawn !== null || c.status === "merged" || !pl.body?.trim()) return;
  const title = pl.title?.trim() || c.title;
  c.versions.push({ version: c.versions.length + 1, day: d, by: ev.actor, byUserId: uid, title, body: pl.body, overall: typeof pl.overall === "number" ? pl.overall : null });
  c.title = title;
  c.body = pl.body;
  c.history.push(ev);
};

const merged: Handler = (ctx, { ev, pl, d, target, uid }) => {
  // The desk closes an undecided case as a duplicate of another (plan SEE, D17). The reducer does not check who wrote it (the server does).
  const c = ctx.cases[target];
  const destId = pl.into;
  const dest = typeof destId === "string" ? ctx.cases[destId] : undefined;
  // The target may be missing from a reader's log (viewer-log cuts a case they may not open, SEE D24): the merged case is still marked merged,
  // and only the target's side is skipped. A target the log does hold keeps every rule below.
  if (!c || typeof destId !== "string" || destId === c.id || dest === c) return;
  if (!(c.status === "open" || c.status === "asked" || c.status === "discussion") || c.decided !== null || c.withdrawn !== null || c.merged !== null) return;
  if (dest && (dest.merged !== null || dest.withdrawn !== null)) return;
  // A case that absorbed repeats stays the destination: it is not merged again, so every merge points at a case that stays and no chain or cycle can form.
  if (c.mergedIn.length > 0) return;
  unpause(c, d);
  c.merged = { into: destId, day: d, by: ev.actor, byUserId: uid, note: (pl.note ?? "").trim().slice(0, 300) };
  endReview(c);
  c.status = "merged";
  dest?.mergedIn.push({ id: c.id, userId: c.fromUserId, day: d });
  c.history.push(ev);
};

const followed: Handler = (ctx, { ev, target, uid }) => {
  // Not in the history: following is the follower's own business, not a fact of the idea's story.
  const c = ctx.cases[target];
  if (!c || uid === null) return;
  const rest = (c.followers ?? []).filter((x) => x !== uid);
  c.followers = ev.type === "case.followed" ? [...rest, uid] : rest;
};

const linked: Handler = (ctx, { ev, pl, target }) => {
  // Two cases marked as related: both stay as they are (plan SEE, D17).
  const c = ctx.cases[target];
  const peerId = pl.to;
  const other = typeof peerId === "string" ? ctx.cases[peerId] : undefined;
  if (!c || !other || other === c || c.merged !== null || other.merged !== null || c.withdrawn !== null || c.links.includes(other.id)) return;
  c.links.push(other.id);
  other.links.push(c.id);
  c.history.push(ev);
};

const folder: Handler = (ctx, { ev, pl, target }) => {
  // Only the folder job's, and only an https address. Not in the history: nobody did anything to the idea.
  const c = ctx.cases[target];
  if (!c || !byFolderJob(ev) || pl.system !== "sharepoint" || typeof pl.url !== "string" || !/^https:\/\//i.test(pl.url)) return;
  c.folder = pl.url;
};

export const RAISE_HANDLERS: [string, Handler][] = [
  ["case.raised", raised],
  ["case.read", read],
  ["case.revised", revised],
  ["case.merged", merged],
  ["case.followed", followed],
  ["case.unfollowed", followed],
  ["case.linked", linked],
  ["case.folder", folder],
];
