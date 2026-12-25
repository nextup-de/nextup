"use client";
// WorkspaceProvider's seed and event log. Local mode: the log this browser keeps. Server mode: the company's log out
// of Postgres, plus the cases loaded on their own page, the sample data's events and this browser's pending appends.
import { useMemo, useState } from "react";
import type { Role } from "@/config/roles";
import type { SeedProject } from "@/features/projects/types";
import { emptyLog, type CaseEvent, type EventLog } from "@/features/cases/events";
import { sampleDataOn, withSampleData } from "@/features/demo/sample-data";
import { isAddedSample } from "@/features/demo/sample-project";
import type { Seed, SeedCase } from "@/features/company/types";
import { isSampleId } from "@/lib/utils/sample-id";
import type { TenantInfo, ViewerInfo } from "./types";

export type Loaded = { events: CaseEvent[]; cases: SeedCase[]; projects: SeedProject[] };
type Args = {
  tenant: TenantInfo; shippedSeed: Seed; initialLog?: EventLog; viewer?: ViewerInfo | null; role: Role;
  localLog: EventLog; demoSwitched: boolean | undefined;
};

export function useDemoLog({ tenant, shippedSeed, initialLog, viewer, localLog, demoSwitched, role }: Args) {
  const serverMode = Boolean(viewer);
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
  const [loaded, setLoaded] = useState<Loaded>({ events: [], cases: [], projects: [] });

  // The dev panel's Demo data switch: sample cases, ideas and projects around whoever is looking, in this tab only.
  const sampleData = sampleDataOn(tenant, demoSwitched);
  const [sampleDay] = useState(() => initialLog?.day ?? 0); // fixed at load, so +1 day still ages the sample cases
  const sampleWho = useMemo(() => {
    if (viewer) return { userId: viewer.userId, name: viewer.name, handle: viewer.handle };
    const who = (shippedSeed.personas.find((r) => r.id === role) ?? shippedSeed.personas[shippedSeed.personas.length - 1]).who;
    return { userId: who.userId ?? null, name: who.name, handle: who.handle };
  }, [viewer, shippedSeed.personas, role]);

  const seed = useMemo<Seed>(() => {
    if (sampleData) return withSampleData(shippedSeed, { ...sampleWho, role }, sampleDay);
    if (loaded.cases.length + loaded.projects.length === 0) return shippedSeed;
    const cases = new Set(shippedSeed.cases.map((c) => c.id));
    const projects = new Set((shippedSeed.projects ?? []).map((p) => p.id));
    return {
      ...shippedSeed,
      cases: shippedSeed.cases.concat(loaded.cases.filter((c) => !cases.has(c.id))),
      projects: (shippedSeed.projects ?? []).concat(loaded.projects.filter((p) => !projects.has(p.id))),
    };
  }, [shippedSeed, loaded, sampleData, sampleWho, role, sampleDay]);

  const log = useMemo<EventLog>(() => {
    if (!serverMode) return localLog;
    const shipped = initialLog ?? emptyLog();
    const known = new Set(shipped.events.map((e) => e.id));
    const older = loaded.events.filter((e) => !known.has(e.id));
    // What was done to the sample data stays in this browser: the server has no such cases.
    // The dev panel's added sample projects stay too, with the switch on or off.
    const sample = localLog.events.filter((e) => isSampleId(e.target) && (sampleData || isAddedSample(e.target)));
    const base = older.length + sample.length === 0 ? shipped : { events: older.concat(shipped.events, sample), day: shipped.day };
    const have = new Set(base.events.map((e) => e.id));
    const extra = pending.filter((e) => !have.has(e.id));
    if (extra.length === 0) return base;
    const dayDelta = extra.reduce((n, e) => (e.type === "day.advanced" ? n + (e.payload.by ?? 1) : n), 0);
    return { events: base.events.concat(extra), day: base.day + dayDelta };
  }, [serverMode, localLog, initialLog, pending, loaded, sampleData]);

  return { seed, log, sampleData, setPending, setLoaded };
}
