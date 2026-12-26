// The last question before an event is stored: can everyone still read the log with it? The rules ask who and when. An event with a wrong
// form would pass them, stay in the log for good, and break the page of everyone who receives its case.
import type { CaseEvent, EventLog } from "@/features/cases/events";
import { wellFormed } from "@/features/cases/payload-shape";
import { reduce } from "@/features/cases/reducer";
import type { Seed } from "@/features/company/types";

export function storable(seed: Seed, log: EventLog, ev: Omit<CaseEvent, "ts" | "day">): boolean {
  if (!wellFormed(ev.payload)) return false;
  try {
    reduce(seed, { ...log, events: [...log.events, { ...ev, ts: Date.now(), day: log.day }] });
    return true;
  } catch {
    return false; // what the form cannot say: a value the reducer cannot replay
  }
}
