"use client";
// WorkspaceProvider's seed and event log. Local mode: the log this browser keeps. Server mode: the company's log out
// of Postgres, plus the cases loaded on their own page, the sample data's events and this browser's pending appends.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SeedProject } from "@/features/projects/types";
import { emptyLog, type CaseEvent, type EventLog } from "@/features/cases/events";
import { withNews, type ShellHeld, type ShellNews } from "@/features/cases/shell-news";
import type { Seed, SeedCase, ViewerFacts } from "@/features/company/types";
import { loadCaseLog } from "@/server/actions/case-log";

type Loaded = { events: CaseEvent[]; cases: SeedCase[]; projects: SeedProject[]; facts: ViewerFacts };
const NO_FACTS: ViewerFacts = { lineCases: [], ruleApprovals: {} };
/** Both together; where they differ, the second is the newer. */
const withFacts = (a: ViewerFacts, b: ViewerFacts): ViewerFacts =>
  ({ lineCases: [...new Set([...a.lineCases, ...b.lineCases])], ruleApprovals: { ...a.ruleApprovals, ...b.ruleApprovals } });

type Args = {
  slug: string; serverMode: boolean; shippedSeed: Seed; initialLog?: EventLog; held?: ShellHeld;
  /** The log this browser keeps, and with a server which of its events count (sample data's). */
  localLog: EventLog; keepsHere: (e: CaseEvent) => boolean;
  /** The seed with the sample data in it, shown instead of the company's; null without. */
  sampleSeed: Seed | null;
};

/** What this tab has of the company, for whoever asks outside a render. */
export type Tab = {
  held: () => ShellHeld | undefined;
  /** Has a write's news come since the last full load? Then a page read before it may show what was. */
  ahead: () => boolean;
  addNews: (news: ShellNews) => void;
};

/** The company's log and seed: as the last full load brought them, with the news of this tab's writes since. The next full load replaces both. */
function useNews(shippedSeed: Seed, initialLog: EventLog | undefined, held: ShellHeld | undefined) {
  const [news, setNews] = useState<{ on: EventLog; log: EventLog; seed: Seed } | null>(null);
  const at = useRef({ on: initialLog, seed: shippedSeed, held, ahead: false });
  useEffect(() => { at.current = { on: initialLog, seed: shippedSeed, held, ahead: false }; }, [initialLog, shippedSeed, held]);

  const tab = useMemo<Tab>(() => ({
    held: () => at.current.held,
    ahead: () => at.current.ahead,
    addNews: (n) => {
      const { on, seed, held: has } = at.current;
      // A full load came in between: it has the write already, or the next poll sees that it lacks it.
      if (!on || has?.mark !== n.base) return;
      at.current = { on, seed, held: { ...has, mark: n.mark }, ahead: true };
      setNews((cur) => ({ on, ...(cur?.on === on ? withNews(cur.log, cur.seed, n) : withNews(on, seed, n)) }));
    },
  }), []);
  const now = news !== null && news.on === initialLog ? news : null;
  return { companySeed: now?.seed ?? shippedSeed, companyLog: now?.log ?? initialLog, tab };
}

export function useCompanyLog({ slug, serverMode, shippedSeed: loadedSeed, initialLog, held, localLog, keepsHere, sampleSeed }: Args) {
  const { companySeed: shippedSeed, companyLog, tab } = useNews(loadedSeed, initialLog, held);

  // Server mode: events this browser just appended, held until the server echoes them back.
  // Appended synchronously so act.raise() can still return the new id to its caller.
  const [pending, setPending] = useState<CaseEvent[]>([]);

  // Drop optimistic events once the server's copy contains them. Adjusted during render rather
  // than in an effect - React supports this for "derive state from a changed prop", and it avoids
  // the extra commit an effect would cost.
  const [seenLog, setSeenLog] = useState(initialLog);
  if (serverMode && initialLog !== seenLog) {
    setSeenLog(initialLog);
    const have = new Set((initialLog?.events ?? []).map((e) => e.id));
    setPending((p) => (p.some((e) => have.has(e.id)) ? p.filter((e) => !have.has(e.id)) : p));
  }

  // Cases loaded on their own page. Kept in state, so the 8 s refreshes of the same page do not drop them.
  const [loaded, setLoaded] = useState<Loaded>({ events: [], cases: [], projects: [], facts: NO_FACTS });

  const seed = useMemo<Seed>(() => {
    if (sampleSeed) return sampleSeed;
    if (loaded.events.length + loaded.cases.length + loaded.projects.length === 0) return shippedSeed;
    const cases = new Set(shippedSeed.cases.map((c) => c.id));
    const projects = new Set((shippedSeed.projects ?? []).map((p) => p.id));
    return {
      ...shippedSeed,
      cases: shippedSeed.cases.concat(loaded.cases.filter((c) => !cases.has(c.id))),
      projects: (shippedSeed.projects ?? []).concat(loaded.projects.filter((p) => !projects.has(p.id))),
      viewerFacts: withFacts(loaded.facts, shippedSeed.viewerFacts ?? NO_FACTS),
    };
  }, [shippedSeed, loaded, sampleSeed]);

  const log = useMemo<EventLog>(() => {
    if (!serverMode) return localLog;
    const shipped = companyLog ?? emptyLog();
    const known = new Set(shipped.events.map((e) => e.id));
    const older = loaded.events.filter((e) => !known.has(e.id));
    const sample = localLog.events.filter(keepsHere);
    const base = older.length + sample.length === 0 ? shipped : { events: older.concat(shipped.events, sample), day: shipped.day };
    const have = new Set(base.events.map((e) => e.id));
    const extra = pending.filter((e) => !have.has(e.id));
    if (extra.length === 0) return base;
    const dayDelta = extra.reduce((n, e) => (e.type === "day.advanced" ? n + (e.payload.by ?? 1) : n), 0);
    return { events: base.events.concat(extra), day: base.day + dayDelta };
  }, [serverMode, localLog, keepsHere, companyLog, pending, loaded]);

  const loadCase = useCallback(async (id: string): Promise<boolean> => {
    if (!serverMode) return true;
    const got = await loadCaseLog(slug, id);
    if (!got.ok) return false;
    setLoaded((cur) => {
      const have = new Set(cur.events.map((e) => e.id));
      return {
        events: cur.events.concat(got.events.filter((e) => !have.has(e.id))),
        cases: got.seedCase && !cur.cases.some((c) => c.id === got.seedCase?.id) ? cur.cases.concat(got.seedCase) : cur.cases,
        projects: cur.projects.concat(got.seedProjects.filter((p) => !cur.projects.some((x) => x.id === p.id))),
        facts: withFacts(cur.facts, got.facts),
      };
    });
    return true;
  }, [serverMode, slug]);

  return { seed, log, setPending, loadCase, tab };
}
