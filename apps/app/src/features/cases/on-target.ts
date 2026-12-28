// The events of one case or project out of a log, without reading the whole log for each: a list of 500 cases asks this for every row, and
// every click makes a new log. The first question about a log sorts its events by target, in log order; the log itself is never changed
// (a new event makes a new list), so what was sorted stays true, and goes when the log goes.
import type { CaseEvent } from "./events";

type Log = { readonly events: readonly CaseEvent[] };

const NONE: readonly CaseEvent[] = [];
const sorted = new WeakMap<readonly CaseEvent[], ReadonlyMap<string, readonly CaseEvent[]>>();

function byTarget(events: readonly CaseEvent[]): ReadonlyMap<string, readonly CaseEvent[]> {
  const known = sorted.get(events);
  if (known) return known;
  const out = new Map<string, CaseEvent[]>();
  for (const e of events) {
    if (e.target === null) continue;
    const list = out.get(e.target);
    if (list) list.push(e);
    else out.set(e.target, [e]);
  }
  sorted.set(events, out);
  return out;
}

/** The log's events on this target, in log order. */
export const eventsOnTarget = (log: Log, target: string): readonly CaseEvent[] => byTarget(log.events).get(target) ?? NONE;
