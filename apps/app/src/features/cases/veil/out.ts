// Ids that keep a handle anonymous (Kevin, 26 Dec 2026). An idea raised under "Anonymous #4471" carried its raiser's real user id to every
// browser that may open it, and the same id stands beside their name on the org chart. So a person under a handle leaves the server under an
// id made for that one idea; beside their real name they keep their own id, and nothing ties the two together.
//
// - Scope: one idea. In a project the raiser of a source keeps the id of the idea they raised; anybody else under a handle gets one id for the
//   project. With several sources each author keeps their own idea's id, so an id never says that two ideas have the same raiser.
// - What decides is the label beside the id: a handle hides the id, a name shows it. The viewer's own id is never swapped.
// - An id without a label: the system's is judged by where the person stands, a person's own goes as they go, and one they wrote about somebody
//   else stays as they wrote it. Otherwise whoever sends a colleague's id into an idea would see from what comes back whether they raised it.
// - An act that says who did it (naming its own actor, or one only the named lead may do) goes out by that name, never under the handle: the
//   handle beside it would name the raiser of every idea that carries it. What anyone could have written stays under the handle.
//
// Pure. The ids themselves are made on the server, with its secret (server/veil.ts), only when something is sent to a browser: the log the server
// checks rights against always has the real ones. veil/back.ts is the way back, for that idea and the people under a handle on it.
import { HANDLE_PREFIX } from "@/features/auth/handle";
import type { SeedProject } from "@/features/projects/types";
import type { CaseEvent, EventPayload, SeedEvent } from "../events";
import { underHandle } from "../stamp";
import {
  factsOf, fields, hiddenAt, otherOf, PAIRS, pairsOf, scopeFor, seedEvent, setOther, text, toHandle, type Facts, type Fields, type IdFor, type VeilSeed,
} from "./facts";

const LABEL_OF = new Map<string, string>(PAIRS.map(([label, id]) => [id, label]));

/**
 * What a project shows by name anyway: only its lead, a co-lead or the sponsor may do these, or the page names who did (a form's answer, an
 * ask for help). Every other project event may be anybody's on the team and keeps the handle.
 */
export const NAMED_PROJECT_ACTS: ReadonlySet<string> = new Set([
  "project.lead.answered", "project.template", "project.invited", "project.invite.answered", "project.goal", "project.start.moved", "project.renamed",
  "project.member", "project.handed", "project.baseline", "project.started", "project.linked", "project.sync", "project.done", "project.measured",
  "project.measure.confirmed", "project.measure.questioned", "project.baseline.confirmed", "project.stopped", "project.doneby.moved", "project.paused",
  "project.resumed", "project.howwework", "project.update", "project.lead.changed", "project.help.asked", "project.form.answered",
  "agent.accepted", "agent.dismissed", "agent.switched",
]);
/** The same on the idea of a project: only the raiser or the lead may do these after the yes. */
const LEAD_CASE_ACTS: ReadonlySet<string> = new Set(["case.revised", "case.costed", "case.provisional"]);

/** Does the payload name the person who wrote it, by name or where only their own id can stand? */
function namesItself(f: Facts, e: CaseEvent, me: string): boolean {
  const pl = e.payload as Fields;
  if (pairsOf(pl).some(([label, id]) => id === me && !underHandle(label))) return true;
  const own = e.type === "project.invite.answered" || e.type === "project.member" || e.type.startsWith("person.") ? pl.userId : fields(pl.step).ownerUserId;
  return own === me && !hiddenAt(f, e.target ?? "", me);
}

/** Does this event say itself who did it, by the name the page shows for them? Then the handle must not stand beside it. */
function saysWho(f: Facts, e: CaseEvent, me: string, seated: ReadonlySet<string>): boolean {
  const target = e.target ?? "", project = f.projectOf.get(target);
  const byName = (scope: string | undefined) => scope !== undefined && f.named.get(scope)?.has(me) === true;
  if (namesItself(f, e, me)) return true;
  if (e.type === "case.invite.declined") return byName(target);
  if (e.type === "case.step.answered" || e.type === "case.commented") {
    const step = f.asked.get(e.payload.stepId ?? "");
    return step?.userId === me && step.byName;
  }
  if (e.type === "case.approval") return seated.has(me); // only the person whose seat the step names may answer it
  if (e.type === "project.commented") return f.helped.has(e.id); // the sponsor's answer to an ask for help
  if (e.type === "case.reopened") return e.payload.why === "stopped" && byName(project); // sent back with the stop, by whoever stopped it
  if (LEAD_CASE_ACTS.has(e.type)) return f.raiser.get(target) !== me && byName(project);
  return NAMED_PROJECT_ACTS.has(e.type) && (byName(target) || (e.type === "project.form.answered" && seated.has(me)));
}

type Ctx = {
  /** Whose browser it is: their own id stays as it is. */
  viewerId: string; idFor: IdFor;
  /** The people the org chart shows by name. */
  seated: ReadonlySet<string>;
  /** The name of a person, for an act that goes out by name; null when unknown. */
  nameOf: (userId: string) => string | null;
};

/** What one viewer sees of an id and of an event. */
function facesFor(f: Facts, ctx: Ctx) {
  const swap = (target: string, id: string): string => (id === ctx.viewerId ? id : ctx.idFor(scopeFor(f, target, id), id));
  /** The id as it goes out: `label` is what stands beside it, `bare` whether to hide it when nothing does. */
  const face = <T>(target: string, id: T, label: string | null, bare = (x: string) => hiddenAt(f, target, x)): T | string =>
    typeof id === "string" && (label !== null ? underHandle(label) : bare(id)) ? swap(target, id) : id;

  /** `hidden`: the writer goes out under the handle, so their own id does too. */
  const payloadOf = (e: CaseEvent, hidden: boolean): EventPayload => {
    const target = e.target ?? "", was = e.payload, writer = e.actorUserId ?? null;
    const bare = writer === null ? undefined : (id: string) => hidden && id === writer;
    const inside = (v: unknown): unknown => {
      if (Array.isArray(v)) return v.map(inside);
      if (v === null || typeof v !== "object") return face(target, v, null, bare);
      const o = v as Fields;
      return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, LABEL_OF.has(k) ? face(target, x, text(o[LABEL_OF.get(k)!]), bare) : inside(x)]));
    };
    const pl = inside(was) as EventPayload;
    const labels = was.invited ?? [], ids = was.invitedUserIds ?? [];
    if (ids.length > 0 && ids.length === labels.length) pl.invitedUserIds = ids.map((id, i) => face(target, id, text(labels[i]), bare));
    // The clock's reminder names whom the step asks, as the step does.
    const step = f.asked.get(was.stepId ?? "");
    if (step && was.userId === step.userId) pl.userId = step.byName ? was.userId : swap(target, step.userId);
    const other = otherOf(was as Fields);
    if (other !== null) setOther(pl as Fields, toHandle(f, e, other) ? swap(target, other) : other);
    delete pl.withHandle;
    return pl;
  };

  const eventOf = (e: CaseEvent): CaseEvent => {
    const me = e.actorUserId ?? null;
    if (me === null || me === ctx.viewerId || !underHandle(e.actor)) return { ...e, payload: payloadOf(e, false) };
    const real = saysWho(f, e, me, ctx.seated) ? ctx.nameOf(me) : null;
    return real !== null ? { ...e, actor: real, payload: payloadOf(e, false) } : { ...e, actorUserId: swap(e.target ?? "", me), payload: payloadOf(e, true) };
  };
  return { face, eventOf };
}

/** The log and the seed as this viewer's browser gets them. */
export function veil(events: readonly CaseEvent[], seed: VeilSeed, ctx: Ctx): { events: CaseEvent[]; seed: VeilSeed } {
  const f = factsOf(events, seed);
  const { face, eventOf } = facesFor(f, ctx);
  const history = <T extends { id: string; seedEvents?: SeedEvent[] }>(row: T): T => (row.seedEvents === undefined ? row : {
    ...row,
    seedEvents: row.seedEvents.map((e) => {
      const { actor, actorUserId, payload } = eventOf(seedEvent(e, row.id));
      return { ...e, actor, actorUserId, payload };
    }),
  });
  const people = (p: SeedProject, ids: string[], labels: string[] = []): string[] => {
    const raised = (id: string) => p.sources.some((c) => f.raiser.get(c) === id);
    return ids.map((id, i) => face(p.id, id, ids.length === labels.length ? labels[i] : raised(id) ? HANDLE_PREFIX : null));
  };
  return {
    events: events.map(eventOf),
    seed: {
      cases: seed.cases.map((c) => ({ ...history(c), ...(c.fromUserId ? { fromUserId: face(c.id, c.fromUserId, c.from) } : {}) })),
      ideas: seed.ideas.map(history),
      projects: seed.projects?.map((p) => ({
        ...history(p),
        ...(p.leadUserId ? { leadUserId: face(p.id, p.leadUserId, p.lead) } : {}),
        ...(p.memberUserIds ? { memberUserIds: people(p, p.memberUserIds, p.members) } : {}),
        ...(p.authorUserIds ? { authorUserIds: people(p, p.authorUserIds, p.authors) } : {}),
      })),
      // The persona of a role has a name, an id and a handle in one row. Only the viewer's own is read (components/workspace/usePersona.ts).
      personas: seed.personas.map((r) => (r.who.userId === ctx.viewerId ? r : { ...r, who: { ...r.who, handle: null } })),
    },
  };
}
