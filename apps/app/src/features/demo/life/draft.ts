// A project draft in Musterwerk's day (the way from idea to project of 16 Nov 2026, docs/DESIGN_RULES.md §8): the draft the last
// approval opened is set up over the next working days, one thing a day, as its lead would - the lead takes it, invites colleagues and the
// desk as sponsor and writes the goal, the invited answer, the lead takes the baseline, a second person confirms it where a reward is
// possible, and then the lead plans the steps and starts it. From there the running project is plan.ts's. Pure.
import { seatsOfRole } from "@/features/auth/identity";
import type { State } from "@/features/cases/reducer";
import { baselineNeedsConfirm, rewardPossible } from "@/features/projects/result";
import type { ReducedProject } from "@/features/projects/types";
import { LIFE_IDEAS, GENERAL_IDEAS, type LifeIdea } from "./catalog";
import { simulated, type DayCtx, type LifePerson, type Rng } from "./shared";

const ALL_IDEAS: readonly LifeIdea[] = [...Object.values(LIFE_IDEAS).flat(), ...GENERAL_IDEAS];
export const ideaByTitle = (title: string): LifeIdea | null => ALL_IDEAS.find((i) => i.title === title) ?? null;

/** Running simulated projects a demo account joins at most (they get a step of their own in each). */
const FOCUS_PROJECTS_MAX = 2;

const DECLINE = "Ich bin die nächsten Wochen im Kundenaudit gebunden. Gerne beim nächsten Mal.";

/** The last day an event of this type was written on the project; null when none was. */
const dayOf = (p: ReducedProject, type: string): number | null => p.history.findLast((e) => e.type === type)?.day ?? null;

/** A working day after `since` the lead gets to it: most days, for sure on the third. */
const due = (r: Rng, today: number, since: number): boolean => today - since >= 1 && (r.chance(0.6) || today - since >= 3);

/**
 * Who may confirm a number the project's lead or `typedBy` typed (the baseline, a result) and is a colleague the simulation writes as: the
 * sponsor, the route's deputy, a manager (projects/permissions.ts, projects/confirm.ts). Never the lead, never who typed it.
 */
export function confirmerOf(p: ReducedProject, state: State, ctx: DayCtx, typedBy: string | null = p.baseline?.byUserId ?? null): LifePerson | null {
  const not = (u: string | null) => u !== null && u !== p.leadUserId && u !== typedBy;
  const sponsor = not(p.sponsorUserId) ? simulated(ctx, p.sponsorUserId) : null;
  if (sponsor) return sponsor;
  const deputyRoleId = state.routes.find((x) => x.id === p.routeId)?.deputyRoleId ?? null;
  const deputies = deputyRoleId === null ? [] : seatsOfRole(state.seats, deputyRoleId).map((s) => s.userId).filter(not);
  if (deputies.length > 0) return simulated(ctx, deputies[0]);
  return ctx.people.find((x) => x.role === "manager" && not(x.id) && simulated(ctx, x.id) !== null) ?? null;
}

/** One draft on one day, as its steps below read it: its lead, the day's own chance, and what the idea it came from says of its project. */
type Draft = { p: ReducedProject; lead: LifePerson; state: State; ctx: DayCtx; r: Rng; pj: LifeIdea["project"] | undefined };

const keyOf = (p: ReducedProject) => (what: string) => `${p.id}:${what}`;

/** Colleagues of the lead's department, one or two of them, invited to the team; the desk that said yes invited as sponsor. */
function inviteTeam({ p, lead, ctx, r }: Draft): void {
  const { at, people } = ctx;
  const key = keyOf(p);
  const colleagues = people.filter((x) => x.dept === lead.dept && x.id !== lead.id && x.id !== p.deciderUserId
    && simulated(ctx, x.id) && !p.memberUserIds.includes(x.id));
  const n = Math.min(colleagues.length, r.int(1, 2));
  const picked = colleagues.map((x) => ({ x, k: r.next() })).sort((a, b) => a.k - b.k).slice(0, n).map((y) => y.x);
  for (const x of picked) at(key(`invite:${x.id}`), "project.invited", lead, p.id, { userId: x.id, role: "member" });
  const sponsor = simulated(ctx, p.deciderUserId);
  if (sponsor && sponsor.id !== lead.id) at(key(`invite:${sponsor.id}`), "project.invited", lead, p.id, { userId: sponsor.id, role: "sponsor" });
}

/** The demo accounts, each in at most FOCUS_PROJECTS_MAX running projects. */
function addDemoAccounts({ p, lead, ctx }: Draft, joined: Map<string, number>): void {
  for (const f of ctx.people.filter((x) => ctx.focus.has(x.id))) {
    const joinedNow = joined.get(f.id) ?? 0;
    if (f.id === lead.id || p.memberUserIds.includes(f.id) || joinedNow >= FOCUS_PROJECTS_MAX) continue;
    joined.set(f.id, joinedNow + 1);
    ctx.at(keyOf(p)(`member:${f.id}`), "project.member", lead, p.id, { name: f.name, userId: f.id, on: true });
  }
}

function writeGoal({ p, lead, ctx, pj }: Draft): void {
  ctx.at(keyOf(p)("goal"), "project.goal", lead, p.id, {
    goal: ideaByTitle(p.title)?.upside ?? p.title,
    doneWhen: pj
      ? `Alle Schritte umgesetzt und „${pj.metric}“ ${pj.better === "down" ? "gesenkt" : "gesteigert"} gemessen.`
      : "Alle Schritte umgesetzt und die Wirkung gemessen.",
    doneBy: ctx.today + 32,
  });
}

/** The invited answer on their own pace, mostly yes. */
function answerInvites({ p, ctx }: Draft): void {
  for (const inv of p.invites) {
    const who = inv.state === "pending" ? simulated(ctx, inv.userId) : null;
    const r = ctx.rng(inv.id);
    if (!who || ctx.today - inv.day < 1 || !r.chance(0.7)) continue;
    const take = inv.role === "sponsor" || !r.chance(0.1);
    const answer = { inviteId: inv.id, userId: who.id, take, ...(take ? {} : { reason: DECLINE }) };
    ctx.at(keyOf(p)(`answer:${inv.id}`), "project.invite.answered", who, p.id, answer);
  }
}

/** The baseline, as the idea measures it. A number needs a second person where a reward is possible; with nobody to confirm it, none. */
function takeBaseline({ p, lead, state, ctx, r, pj }: Draft): void {
  const sponsorAsked = p.invites.some((i) => i.role === "sponsor" && i.state !== "declined" && i.state !== "lapsed" && simulated(ctx, i.userId));
  const confirmable = !rewardPossible(state.rules) || sponsorAsked || confirmerOf(p, state, ctx) !== null;
  const key = keyOf(p)("baseline");
  if (pj && confirmable) {
    const value = Math.round((pj.base[0] + r.next() * (pj.base[1] - pj.base[0])) * 10) / 10;
    ctx.at(key, "project.baseline", lead, p.id, { metric: pj.metric, unit: pj.unit, value, better: pj.better, source: "manual" });
  } else ctx.at(key, "project.baseline", lead, p.id, { none: true, why: "Wird mit dem ersten Schritt erhoben." });
}

/** A second person confirms the number, a day later at the earliest. */
function confirmBaseline({ p, state, ctx, r }: Draft, baseline: NonNullable<ReducedProject["baseline"]>): void {
  const by = confirmerOf(p, state, ctx);
  if (!by || ctx.today - baseline.day < 1 || !r.chance(0.7)) return;
  const payload = baseline.eventId ? { baselineEventId: baseline.eventId } : {};
  ctx.at(keyOf(p)("baseline:confirmed"), "project.baseline.confirmed", by, p.id, payload);
}

/**
 * One working day of a draft in setup whose lead the simulation writes as. `joined` counts the running simulated projects each demo account is
 * in; the lead adds them to the team (at most FOCUS_PROJECTS_MAX), so each has a step of their own once it starts.
 */
export function draftDay(p: ReducedProject, lead: LifePerson, state: State, ctx: DayCtx, joined: Map<string, number>): void {
  const { today, at, people, focus } = ctx;
  const r = ctx.rng(p.id);

  // 1. The lead named in the yes takes it.
  if (p.leadState === "pending") {
    if (due(r, today, p.leadAskedDay ?? p.openedDay)) at(keyOf(p)("lead"), "project.lead.answered", lead, p.id, { take: true });
    return;
  }
  const taken = dayOf(p, "project.lead.answered") ?? p.openedDay;
  const draft: Draft = { p, lead, state, ctx, r, pj: ideaByTitle(p.title)?.project };

  // 2. The team and the goal.
  if (p.goal === null) {
    if (!due(r, today, taken)) return;
    inviteTeam(draft);
    addDemoAccounts(draft, joined);
    writeGoal(draft);
    return;
  }

  // 3. The invited answer; 4. the baseline, and its confirmation where one is needed.
  answerInvites(draft);
  if (p.baseline === null) {
    if (due(r, today, dayOf(p, "project.goal") ?? taken)) takeBaseline(draft);
    return;
  }
  if (baselineNeedsConfirm(p, state.rules)) return confirmBaseline(draft, p.baseline);

  // 5. Planned and started once the invited had a day to answer.
  const ready = Math.max(p.baseline.confirmed?.day ?? p.baseline.day, ...p.invites.map((i) => i.day + 1));
  if (!due(r, today, ready)) return;
  const team = people.filter((x) => p.memberUserIds.includes(x.id) && !focus.has(x.id));
  planAndStart(p, lead, r, today, team, people, focus, ctx.at);
}

/**
 * The plan of a project the simulation starts: two milestones (the work done, then the effect measured), the idea's four steps with dates,
 * owned by the lead and the team (the second by a demo account on the team), then the start and the first step in Doing.
 */
export function planAndStart(
  p: ReducedProject, lead: LifePerson, r: Rng, today: number, team: readonly LifePerson[], people: readonly LifePerson[], focus: ReadonlySet<string>,
  at: DayCtx["at"],
): void {
  const key = keyOf(p);
  const idea = ideaByTitle(p.title);
  if (idea && p.steps.length === 0) {
    // Each demo account on the team owns a step of its own: the second step, and the third for a second one.
    const mine = people.filter((x) => focus.has(x.id) && p.memberUserIds.includes(x.id));
    const m1 = `${p.id}-m1`, m2 = `${p.id}-m2`;
    at(key("m1"), "project.milestone.added", lead, p.id, { milestoneId: m1, title: "Umgesetzt", startDay: today, dueDay: today + 12 });
    at(key("m2"), "project.milestone.added", lead, p.id, { milestoneId: m2, title: "Wirkung gemessen", startDay: today + 12, dueDay: today + 32 });
    idea.project.steps.forEach((text, k) => {
      const owner = (k === 1 || k === 2) && mine[k - 1] ? mine[k - 1] : k === 0 || team.length === 0 ? lead : r.pick(team);
      const stepId = `${p.id}-s${k + 1}`;
      at(key(`step${k}`), "project.step.added", lead, p.id, { stepId, text, owner: owner.name, ownerUserId: owner.id, dueDay: today + 3 * (k + 1) });
      at(key(`step${k}:m`), "project.step.edited", lead, p.id, { stepId, milestoneId: k < 3 ? m1 : m2 });
    });
  }
  at(key("started"), "project.started", lead, p.id);
  if (idea) at(key("doing1"), "project.step.moved", lead, p.id, { stepId: `${p.id}-s1`, to: "doing" });
}
