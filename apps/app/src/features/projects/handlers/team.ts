// Who works on the project: project.member, project.handed, project.lead.answered, project.invited, project.invite.answered,
// project.lead.vacated and project.lead.changed.
import { templateSteps } from "@/features/templates/library";
import type { Invite, InviteRole, ReducedProject } from "../types";
import { factsOf, touchedSteps, type DraftFacts, type ProjectHandler } from "./shared";

/** A new lead or someone off the team is no co-lead any more. Coming back does not bring it back; the lead may ask again. */
function dropCoLead(p: ReducedProject, userId: string): void {
  if (p.coLeadUserIds) p.coLeadUserIds = p.coLeadUserIds.filter((u) => u !== userId);
  if (p.invites) p.invites = p.invites.filter((i) => !(i.userId === userId && i.role === "colead"));
}

/** The lead picks the co-leads: with a new lead every co-lead role and open question ends, and the event that did it is kept for the mail. */
function newLead(p: ReducedProject, userId: string | null, eventId: string): void {
  const ended = (p.coLeadUserIds ?? []).filter((u) => u !== userId && p.memberUserIds.includes(u));
  if (ended.length) p.coLeadsEnded = { eventId, userIds: ended };
  if (p.coLeadUserIds) p.coLeadUserIds = [];
  if (p.invites) p.invites = p.invites.filter((i) => i.role !== "colead");
  if (userId !== null) dropAdded(p, userId);
}

/** Forget that a co-lead added them: the lead put them on the team too, or they are off it. */
function dropAdded(p: ReducedProject, userId: string): void {
  if (p.addedByCoLeadUserIds) p.addedByCoLeadUserIds = p.addedByCoLeadUserIds.filter((u) => u !== userId);
}

/** Frees the open steps of a user who left the team or the company: they have no owner now (MOV D22). Done steps keep theirs. */
function freeSteps(p: ReducedProject, userId: string): void {
  p.steps.forEach((x) => { if (x.column !== "done" && x.ownerUserId === userId) { x.owner = null; x.ownerUserId = null; } });
}

const INVITE_ROLES: readonly InviteRole[] = ["sponsor", "colead", "member", "contributor", "follower"];

/** The lead takes the draft on day `d`: its start window opens, and template steps without a day get theirs. */
function takeLead(p: ReducedProject, f: DraftFacts, d: number): void {
  p.leadState = "taken";
  f.takenDay = d;
  const t = p.template;
  if (!t) return;
  const steps = templateSteps(t.key, t.version);
  p.steps.forEach((x) => {
    const at = x.id.startsWith(`t:${t.key}:${t.version}:`) ? Number(x.id.slice(`t:${t.key}:${t.version}:`.length)) : -1;
    if (at >= 0 && at < steps.length && x.dueDay === null && !touchedSteps.has(x)) x.dueDay = d + steps[at].day;
  });
}

const member: ProjectHandler = (p, { ev, pl }) => {
  const userId = pl.userId;
  if (!userId || userId === p.leadUserId) return;
  const name = pl.name?.trim() ?? "";
  if (pl.coLead !== undefined) {
    // Only ever taken back; it never adds or removes anyone.
    dropCoLead(p, userId);
    return;
  }
  const byCoLead = ev.actorUserId != null && ev.actorUserId !== p.leadUserId && (p.coLeadUserIds ?? []).includes(ev.actorUserId);
  if (pl.on === false) {
    dropCoLead(p, userId);
    dropAdded(p, userId);
    p.memberUserIds = p.memberUserIds.filter((u) => u !== userId);
    if (name) p.members = p.members.filter((m) => m !== name); // the shown list only
    if (pl.unassign === true) {
      // A leaver (MOV D22): no owner on their open steps, and no longer sponsor or follower. Without it, nothing of this happens.
      freeSteps(p, userId);
      if (p.sponsorUserId === userId) p.sponsorUserId = null;
      p.followerUserIds = p.followerUserIds.filter((u) => u !== userId);
    }
  } else if (!p.memberUserIds.includes(userId)) {
    p.memberUserIds.push(userId);
    if (name) p.members.push(name);
    // A manager a co-lead added is not in charge by it (permissions.ts managerInCharge).
    if (byCoLead) p.addedByCoLeadUserIds = [...(p.addedByCoLeadUserIds ?? []), userId];
  } else if (!byCoLead) dropAdded(p, userId);
};

const handed: ProjectHandler = (p, { ev, pl, d, live }) => {
  const toUserId = pl.toUserId ?? null;
  const to = pl.to?.trim() ?? "";
  if (!live || toUserId === null || toUserId === p.leadUserId) return;
  const draftAsk = p.draft && p.startedDay === null;
  // The old lead joins the team (by id; the label list only follows for display). A draft lead who never took it does not.
  if (p.leadUserId !== null && !(draftAsk && p.leadState === "pending") && !p.memberUserIds.includes(p.leadUserId)) {
    p.memberUserIds.push(p.leadUserId);
    if (p.lead) p.members.push(p.lead);
  }
  p.memberUserIds = p.memberUserIds.filter((u) => u !== toUserId);
  if (to) p.members = p.members.filter((m) => m !== to);
  p.leadUserId = toUserId;
  newLead(p, toUserId, ev.id);
  if (to) p.lead = to;
  if (draftAsk) {
    // The new lead is asked again, unless the one handing it over is the new lead (D11); a new window starts.
    const f = factsOf(p);
    f.askId = ev.id;
    f.movedStart = null;
    f.reassignedAt = p.history.length;
    if (toUserId === (ev.actorUserId ?? null)) takeLead(p, f, d);
    else { p.leadState = "pending"; p.leadAskedDay = d; f.takenDay = null; }
  }
};

const leadAnswered: ProjectHandler = (p, { ev, pl, d, live }) => {
  const f = factsOf(p);
  if (!p.draft || p.startedDay !== null || !live || p.leadState !== "pending") return;
  if (pl.askId !== undefined && pl.askId !== f.askId) return; // an answer to an earlier ask
  if (pl.take === true) takeLead(p, f, d);
  else {
    // Declined, or nobody answered: it goes back to the decider, who leads it from this day (D11).
    p.leadUserId = p.deciderUserId;
    p.lead = p.openedBy;
    p.memberUserIds = p.memberUserIds.filter((u) => u !== p.leadUserId);
    newLead(p, p.leadUserId, ev.id);
    f.movedStart = null;
    f.reassignedAt = p.history.length;
    takeLead(p, f, d);
  }
};

const invited: ProjectHandler = (p, { ev, pl, d, live }) => {
  if (!p.draft || !live || p.reward !== null) return;
  const userId = pl.userId;
  const role = INVITE_ROLES.find((r) => r === pl.role);
  if (!userId || !role) return;
  if (role === "follower") {
    if (!p.followerUserIds.includes(userId)) p.followerUserIds.push(userId);
    return;
  }
  // An open invitation stays; a declined or lapsed one is replaced by a new one (a new generation, its own id).
  const same = p.invites.find((i) => i.userId === userId && i.role === role && i.state !== "declined" && i.state !== "lapsed");
  if (same) return;
  p.invites = p.invites.filter((i) => !(i.userId === userId && i.role === role));
  p.invites.push({ id: ev.id, userId, role, state: "pending", day: d, reason: "" });
};

const inviteAnswered: ProjectHandler = (p, { pl, live }) => {
  if (!p.draft || !live || p.reward !== null) return;
  const userId = pl.userId;
  // The answer names its invitation. One without (a legacy write) counts only when the person has exactly one pending.
  const pending = p.invites.filter((i) => i.userId === userId && i.state === "pending");
  const invite: Invite | undefined = pl.inviteId !== undefined ? pending.find((i) => i.id === pl.inviteId) : pending.length === 1 ? pending[0] : undefined;
  if (!invite) return;
  invite.reason = pl.reason?.trim() ?? "";
  if (pl.take === true) {
    invite.state = "accepted";
    if (invite.role === "sponsor") p.sponsorUserId = invite.userId;
    else if ((invite.role === "member" || invite.role === "contributor" || invite.role === "colead") && invite.userId !== p.leadUserId && !p.memberUserIds.includes(invite.userId)) p.memberUserIds.push(invite.userId);
    // The lead asked them, whoever put them on the team first.
    dropAdded(p, invite.userId);
    if (invite.role === "colead" && invite.userId !== p.leadUserId) p.coLeadUserIds = [...(p.coLeadUserIds ?? []).filter((u) => u !== invite.userId), invite.userId];
  } else invite.state = pl.lapsed === true ? "lapsed" : "declined";
};

const leadVacated: ProjectHandler = (p, { pl, d, live }) => {
  const userId = pl.userId;
  if (!live || !userId || userId !== p.leadUserId) return;
  // The label stays for the timeline; the page shows "No lead" from leadUserId.
  p.leadUserId = null;
  p.leadVacatedDay = d;
  freeSteps(p, userId);
};

const leadChanged: ProjectHandler = (p, { ev, pl, live }) => {
  const toUserId = pl.toUserId ?? null;
  if (!live || p.leadVacatedDay === null || toUserId === null) return;
  const to = pl.to?.trim() ?? "";
  p.memberUserIds = p.memberUserIds.filter((u) => u !== toUserId);
  if (to) p.members = p.members.filter((m) => m !== to);
  if (to) p.lead = to;
  p.leadUserId = toUserId;
  newLead(p, toUserId, ev.id);
  p.leadVacatedDay = null;
};

export const TEAM_HANDLERS: [string, ProjectHandler][] = [
  ["project.member", member],
  ["project.handed", handed],
  ["project.lead.answered", leadAnswered],
  ["project.invited", invited],
  ["project.invite.answered", inviteAnswered],
  ["project.lead.vacated", leadVacated],
  ["project.lead.changed", leadChanged],
];
