// The event log this browser keeps: all of a company's log without a database, and with one only what was done to the sample
// data. Later a backend just becomes another place the same events come from.
import { emptyLog, type EventLog } from "@/features/cases/events";
import { browserStore, readKept, removeKept, writeKept } from "./browser-store";

const logKey = (slug: string) => "nextup." + slug + ".log.v1";

function readLog(slug: string): EventLog {
  const cur = readKept<EventLog>(logKey(slug));
  return cur && Array.isArray(cur.events) ? { events: cur.events, day: cur.day | 0 } : emptyLog();
}

export const localLog = browserStore<EventLog>(emptyLog(), readLog);

function setLog(slug: string, log: EventLog) {
  writeKept(logKey(slug), log);
  localLog.set(slug, log);
}
export function updateLog(slug: string, fn: (log: EventLog) => EventLog) {
  setLog(slug, fn(localLog.get(slug)));
}
export function resetLog(slug: string) {
  removeKept(logKey(slug));
  setLog(slug, emptyLog());
}
