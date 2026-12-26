// The way back: an id a browser got for somebody under a handle (veil/out.ts) becomes the person's own again before the server checks or stores
// anything, for that idea only and only for people who stand under a handle on it. Pure.
import type { CaseEvent, EventPayload } from "../events";
import { underHandle } from "../stamp";
import { factsOf, fields, otherOf, pairsOf, PAIRS, scopeFor, setOther, text, type Facts, type Fields, type IdFor, type VeilSeed } from "./facts";
import { isVeiled, mentionsVeiled } from "./id";

/** The user ids an event from a browser names. */
export function idsNamed(payload: EventPayload): string[] {
  const pl = payload as Fields;
  const invited = Array.isArray(pl.invitedUserIds) ? pl.invitedUserIds : [];
  return [...PAIRS.map(([, id]) => pl[id]), fields(pl.waitingOn).userId, fields(pl.step).ownerUserId, otherOf(pl), ...invited].flatMap((id) => text(id) ?? []);
}

type Person = { userId: string; handle: string };

/** Everybody under a handle on this idea or project by the id a browser has for them; a project's authors too, who may have done nothing on it. */
function peopleOn(f: Facts, target: string, idFor: IdFor): Map<string, Person> {
  const authors = (f.sources.get(target) ?? []).flatMap((id): [string, string][] => {
    const raiser = f.raiser.get(id);
    return raiser === undefined ? [] : [[raiser, f.hidden.get(id)?.get(raiser) ?? ""]];
  });
  const all = new Map([...authors, ...(f.hidden.get(target) ?? [])]);
  return new Map([...all].map(([userId, handle]) => [idFor(scopeFor(f, target, userId), userId), { userId, handle }]));
}

/** Does anything in it still hold an id made for an idea? */
const left = (v: unknown): boolean =>
  typeof v === "string" ? isVeiled(v) || isVeiled(otherOf({ chat: v })) : v !== null && typeof v === "object" && Object.values(v).some(left);

/**
 * Does it put a person's own id beside a handle? No screen sends that: whoever knows a handle has the id made for the idea. Taken, it would
 * tell the sender whether the two belong together. A person's own handle and id are theirs to send.
 */
export const ties = (payload: EventPayload, me: string): boolean =>
  pairsOf(payload as Fields).some(([label, id]) => underHandle(label) && id !== me && !isVeiled(id));

/**
 * The payload a browser sent about `target` with the people's own ids; null when an id in it is nobody's under a handle here. The label beside
 * it becomes the handle, whatever was sent, so a guess never comes back beside a name. Where no label goes along, or the server writes the
 * person's name there (an approver is named by their seat), such an id names nobody. A private line keeps whether it went to the handle.
 */
export function unveilPayload(payload: EventPayload, target: string, events: readonly CaseEvent[], seed: VeilSeed, idFor: IdFor): EventPayload | null {
  const pl: Fields = { ...payload };
  delete pl.withHandle; // the server's to say
  const other = otherOf(pl);
  if (other !== null) pl.withHandle = isVeiled(other);
  if (!mentionsVeiled(JSON.stringify(pl))) return pl as EventPayload;

  const people = peopleOn(factsOf(events, seed), target, idFor);
  /** The label and the id that belong there: the handle's when the id is one of theirs, else what was sent. */
  const own = (label: unknown, id: unknown): [unknown, unknown] => {
    const person = text(label) !== null ? people.get(String(id)) : undefined;
    return person ? [person.handle, person.userId] : [label, id];
  };
  if (pl.stepKind !== "approval") {
    for (const [label, id] of PAIRS) if (pl[id] !== undefined) [pl[label], pl[id]] = own(pl[label], pl[id]);
  }
  if (pl.waitingOn) {
    const w = fields(pl.waitingOn);
    const [name, userId] = own(w.name, w.userId);
    pl.waitingOn = { ...w, name, userId };
  }
  const { invited, invitedUserIds: ids } = pl;
  if (Array.isArray(invited) && Array.isArray(ids) && invited.length === ids.length) {
    const rows = ids.map((id, i) => own(invited[i], id));
    pl.invited = rows.map(([label]) => label);
    pl.invitedUserIds = rows.map(([, id]) => id);
  }
  const reader = other === null ? undefined : people.get(other);
  if (reader) setOther(pl, reader.userId);
  return left(pl) ? null : (pl as EventPayload);
}
