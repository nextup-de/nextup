"use client";
// The dev panel's Demo data switch over a company: sample cases, ideas and projects around whoever is looking, in this tab only.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { TenantInfo, ViewerInfo } from "@/components/workspace/types";
import type { Role } from "@/config/roles";
import type { CaseEvent } from "@/features/cases/events";
import type { State } from "@/features/cases/reducer";
import type { Seed } from "@/features/company/types";
import { sampleDataOn, sampleFolderLinks, withSampleData, withSampleFolders } from "@/features/demo/sample-data";
import { isAddedSample } from "@/features/demo/sample-project";
import { updateLog } from "@/lib/local-log";
import { isSampleId } from "@/lib/utils/sample-id";
import { demoSwitch } from "./demo-switch";

type Args = { tenant: TenantInfo; shippedSeed: Seed; day: number; viewer?: ViewerInfo | null; role: Role };

export function useSampleLayer({ tenant, shippedSeed, day, viewer, role }: Args) {
  const switched = useSyncExternalStore(demoSwitch.subscribe, () => demoSwitch.get(tenant.slug), demoSwitch.getServer);
  const sampleData = sampleDataOn(tenant, switched);
  const [sampleDay] = useState(day); // fixed at load, so +1 day still ages the sample cases
  const who = useMemo(() => {
    if (viewer) return { userId: viewer.userId, name: viewer.name, handle: viewer.handle };
    const p = (shippedSeed.personas.find((r) => r.id === role) ?? shippedSeed.personas[shippedSeed.personas.length - 1]).who;
    return { userId: p.userId ?? null, name: p.name, handle: p.handle };
  }, [viewer, shippedSeed.personas, role]);
  // The seed with the sample data in it; null while the switch is off.
  const sampleSeed = useMemo<Seed | null>(
    () => (sampleData ? withSampleData(shippedSeed, { ...who, role }, sampleDay) : null),
    [sampleData, shippedSeed, who, role, sampleDay],
  );
  // With a server: which of this browser's own events count. What was done to the sample data stays here, the server has no such
  // cases. The dev panel's added sample projects stay too, with the switch on or off.
  const keepsHere = useCallback((e: CaseEvent) => isSampleId(e.target) && (sampleData || isAddedSample(e.target)), [sampleData]);
  return { switched, sampleData, sampleSeed, keepsHere };
}

/** A sample project opened in this browser (a yes, the dev panel's Add sample project) gets its folder, as a real one does from the folder job. */
export function useSampleFolders(ready: boolean, projects: State["projects"], slug: string, day: number) {
  useEffect(() => {
    if (ready && sampleFolderLinks(projects).length > 0) updateLog(slug, (prev) => withSampleFolders(prev, projects, day));
  }, [ready, projects, slug, day]);
}
