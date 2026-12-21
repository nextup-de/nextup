// A running project and how it ends: project.sync, project.doneby.moved, project.paused, project.resumed, project.howwework,
// project.update, project.done, project.measured, project.measure.questioned, project.measure.confirmed, project.rewarded,
// project.claimed and project.stopped.
import { SYNC_SYSTEMS } from "../types";
import { readImpact, readSource, sourceLabel } from "../measure-source";
import { revisionMatches } from "../result";
import { verdictOf } from "../verdict";
import { touchedSteps, type ProjectHandler } from "./shared";

const sync: ProjectHandler = (p, { ev, pl, d, live }) => {
  // Send it to the tool, or stop. Not once the project is stopped or recognised (the permissions refuse that too).
  const system = SYNC_SYSTEMS.find((x) => x === pl.system);
  if (!system || typeof pl.on !== "boolean" || !live || p.reward !== null) return;
  p.sync = { system, on: pl.on, day: d, by: ev.actor };
};

const doneByMoved: ProjectHandler = (p, { ev, pl, d, live }) => {
  if (p.startedDay === null || p.doneDay !== null || !live || typeof pl.doneBy !== "number" || !Number.isInteger(pl.doneBy)) return;
  p.doneByMoves.push({ day: d, doneBy: pl.doneBy, why: pl.why?.trim() ?? "", byUserId: ev.actorUserId ?? null, byLead: p.leadUserId !== null && ev.actorUserId === p.leadUserId });
};

const paused: ProjectHandler = (p, { pl, live }) => {
  if (p.startedDay === null || p.doneDay !== null || !live || typeof pl.untilDay !== "number" || !Number.isInteger(pl.untilDay)) return;
  p.pausedUntil = pl.untilDay;
  p.pauseWhy = pl.why?.trim() ?? "";
};

const resumed: ProjectHandler = (p, { live }) => {
  if (live) { p.pausedUntil = null; p.pauseWhy = ""; }
};

const howWeWork: ProjectHandler = (p, { pl, live }) => {
  const weekday = pl.checkInWeekday;
  if (!live || p.doneDay !== null || typeof weekday !== "number" || !Number.isInteger(weekday) || weekday < 1 || weekday > 5) return;
  p.checkInWeekday = weekday;
  p.howWeWorkNote = pl.note?.trim() ?? "";
};

const update: ProjectHandler = (p, { ev, pl, d, live }) => {
  const text = pl.text?.trim();
  if (p.startedDay === null || !live || !text || typeof pl.week !== "number") return;
  p.latestUpdate = { text, week: pl.week, day: d, byUserId: ev.actorUserId ?? null };
};

const done: ProjectHandler = (p, { ev, pl, d, live }) => {
  if (p.startedDay !== null && p.doneDay === null && live) {
    p.doneDay = d;
    p.doneNote = pl.note ?? "";
    // The Done sheet (RES D13, D28): each open step ends as done or as dropped with its reason. A step the list does not know, or that is
    // done already, is left alone; without the list (every old log) nothing else changes.
    if (Array.isArray(pl.openSteps)) {
      for (const o of pl.openSteps) {
        const s = p.steps.find((x) => x.id === o.stepId);
        if (!s || s.column === "done") continue;
        touchedSteps.add(s);
        if (o.end === "done") {
          s.column = "done";
          s.waitingOn = null;
          s.movedDay = d;
          s.doneDay = d;
          if (s.startedDay === null) s.startedDay = d;
        } else if (o.end === "dropped" && !s.dropped) {
          s.dropped = { why: o.why?.trim() ?? "", day: d, byUserId: ev.actorUserId ?? null };
        }
      }
    }
  }
};

const measured: ProjectHandler = (p, { ev, pl, d, rules }) => {
  const check = pl.check;
  if (p.doneDay === null || typeof check !== "number" || !rules.measureDays.includes(check)) return;
  if (typeof pl.value !== "number") return;
  const have = p.measures.find((m) => m.check === check);
  // A second result for a check is taken once, and only as the re-entry of a number that was sent back (RES D14); it names the revision it replaces.
  if (have && !(have.sentBack && !have.reentered && revisionMatches(pl.measureEventId, have.eventId))) return;
  // No trusted system importer exists yet: a client-supplied system source is refused (LOOP/D18).
  if (typeof pl.source === "object" && pl.source !== null && pl.source.kind === "system") return;
  const src = readSource(pl.source);
  const v = verdictOf(p.baseline, pl.value, rules.tolerancePct);
  if (have) {
    // The replacement is a new revision: it has the re-entry's own identity, and nothing confirmed or questioned about the old number carries over.
    have.previous.push({ value: have.value, day: have.day, byUserId: have.byUserId });
    Object.assign(have, {
      value: pl.value, source: sourceLabel(src), note: pl.note ?? "", day: d, by: ev.actor, byUserId: ev.actorUserId ?? null,
      sourceKind: src.kind, sourceInfo: src, impact: readImpact(pl.impact), confirmed: false, confirmedByUserId: null, confirmedDay: null, ...v,
      eventId: ev.id, sentBack: false, reentered: true,
    });
    return;
  }
  p.measures.push({
    check, value: pl.value, source: sourceLabel(src), note: pl.note ?? "", day: d, by: ev.actor, byUserId: ev.actorUserId ?? null,
    sourceKind: src.kind, sourceInfo: src, impact: readImpact(pl.impact), confirmed: false, confirmedByUserId: null, confirmedDay: null, ...v,
    eventId: ev.id, sentBack: false, reentered: false, managerOnly: false, questions: [], previous: [],
  });
  p.measures.sort((a, b) => a.check - b.check);
};

const measureQuestioned: ProjectHandler = (p, { ev, pl, d }) => {
  const m = p.measures.find((x) => x.check === pl.check);
  if (!m || m.confirmed || m.sourceKind === "system" || m.managerOnly || m.sentBack || !revisionMatches(pl.measureEventId, m.eventId)) return;
  // The first questioning sends the check back; one after the re-entry leaves it to the managers (RES D14); any other is ignored.
  if (m.reentered) m.managerOnly = true;
  else if (m.questions.length === 0) m.sentBack = true;
  else return;
  m.questions.push({ day: d, why: pl.why?.trim() ?? "", byUserId: ev.actorUserId ?? null });
};

const measureConfirmed: ProjectHandler = (p, { ev, pl, d }) => {
  const m = p.measures.find((x) => x.check === pl.check);
  // A number that was sent back is not confirmed, and a confirmation names the revision it is for: one for a replaced number never confirms its replacement (RES review).
  if (!m || m.confirmed || m.sentBack || m.sourceKind === "system" || !revisionMatches(pl.measureEventId, m.eventId)) return;
  m.confirmed = true;
  m.confirmedByUserId = ev.actorUserId ?? null;
  m.confirmedDay = d;
};

const rewarded: ProjectHandler = (p, { ev, pl, d, rules }) => {
  if (!p.reward) p.reward = { rule: pl.rule ?? rules.reward.kind, amount: typeof pl.amount === "number" ? pl.amount : null, note: pl.note ?? "", day: d, by: ev.actor };
};

const claimed: ProjectHandler = (p, { ev, d }) => {
  if (p.reward && !p.claimed) p.claimed = { by: ev.actor, day: d };
};

const stopped: ProjectHandler = (p, { ev, pl, d, live }) => {
  if (live && p.reward === null) p.stopped = { day: d, by: ev.actor, why: pl.why ?? "" };
};

export const RUNNING_HANDLERS: [string, ProjectHandler][] = [
  ["project.sync", sync],
  ["project.doneby.moved", doneByMoved],
  ["project.paused", paused],
  ["project.resumed", resumed],
  ["project.howwework", howWeWork],
  ["project.update", update],
  ["project.done", done],
  ["project.measured", measured],
  ["project.measure.questioned", measureQuestioned],
  ["project.measure.confirmed", measureConfirmed],
  ["project.rewarded", rewarded],
  ["project.claimed", claimed],
  ["project.stopped", stopped],
];
