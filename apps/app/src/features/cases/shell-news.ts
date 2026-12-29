// What one write changed for one viewer, so their browser does not load its whole log again. The server cuts the part of the shell around the
// written case or project before and after the write (server/shell-news.ts), both through the boundary of the full load; the difference goes out
// with the answer, and the browser puts it into what it has. Pure, used on both sides. tests/db/shell-news.test.ts proves that what a browser had,
// with the news, is what a full load gives.
import type { Seed, SeedCase, ViewerFacts } from "@/features/company/types";
import type { SeedProject } from "@/features/projects/types";
import type { CaseEvent, EventLog } from "./events";

/** The part of a viewer's log and seed around some cases, as their browser gets it. */
export type ShellPart = { events: CaseEvent[]; cases: SeedCase[]; projects: SeedProject[]; facts: ViewerFacts };
type Changes = {
  /** Events the browser did not have: all of them newer than anything it has. */
  added: CaseEvent[];
  /** Events, seed cases and seed projects it has that look different now. */
  changed: CaseEvent[]; cases: SeedCase[]; projects: SeedProject[];
  /** What the server worked out about these cases, when it is something else now. */
  facts: (ViewerFacts & { of: string[] }) | null;
};
/** `base`: the mark of the log it was made for; on any other it means nothing. `mark`: what that log stands at with it. */
export type ShellNews = Changes & { base: string; mark: string };
/** What a browser says it has: the mark its log came with (lib/db/viewer-changes.ts), and the one of everything else in the shell. */
export type ShellHeld = { mark: string; stamp: string };
/** What an open tab compares: the same, and `page`, which covers what the page shows beside log and shell too (server/shell-data.ts pageStampFor). */
export type PageHeld = ShellHeld & { page: string };

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The rows of `after` that are other ones than in `before`; null when one is gone or new. */
function changedIn<T extends { id: string }>(before: readonly T[], after: readonly T[]): T[] | null {
  const was = new Map(before.map((r) => [r.id, r]));
  if (was.size !== after.length || after.some((r) => !was.has(r.id))) return null;
  return after.filter((r) => !same(r, was.get(r.id)));
}

/** From one part to the other; null when something the browser has is gone, which only a full load can say. */
export function changesBetween(before: ShellPart, after: ShellPart): Changes | null {
  const had = new Set(before.events.map((e) => e.id));
  const changed = changedIn(before.events, after.events.filter((e) => had.has(e.id)));
  const cases = changedIn(before.cases, after.cases), projects = changedIn(before.projects, after.projects);
  if (changed === null || cases === null || projects === null) return null;
  const of = [...new Set([before.facts, after.facts].flatMap((f) => [...f.lineCases, ...Object.keys(f.ruleApprovals)]))];
  const facts = same(before.facts, after.facts) ? null : { ...after.facts, of };
  return { added: after.events.filter((e) => !had.has(e.id)), changed, cases, projects, facts };
}

/** The rows with the changed ones in their places; the same list when none is. */
function put<T extends { id: string }>(rows: T[], changed: readonly T[]): T[] {
  if (changed.length === 0) return rows;
  const now = new Map(changed.map((r) => [r.id, r]));
  return rows.map((r) => now.get(r.id) ?? r);
}

function factsWith(facts: ViewerFacts, news: NonNullable<Changes["facts"]>): ViewerFacts {
  const about = new Set(news.of);
  return {
    lineCases: [...facts.lineCases.filter((id) => !about.has(id)), ...news.lineCases],
    ruleApprovals: { ...Object.fromEntries(Object.entries(facts.ruleApprovals).filter(([id]) => !about.has(id))), ...news.ruleApprovals },
  };
}

/** What the browser has, with the news. What did not change keeps its identity, so nothing that hangs on it is worked out again. */
export function withNews<S extends Seed>(log: EventLog, seed: S, news: Changes): { log: EventLog; seed: S } {
  const { cases, projects, facts } = news;
  return {
    log: { ...log, events: [...put(log.events, news.changed), ...news.added] },
    seed: cases.length + projects.length === 0 && facts === null ? seed : {
      ...seed,
      cases: put(seed.cases, cases),
      ...(seed.projects ? { projects: put(seed.projects, projects) } : {}),
      ...(facts ? { viewerFacts: factsWith(seed.viewerFacts ?? { lineCases: [], ruleApprovals: {} }, facts) } : {}),
    },
  };
}
