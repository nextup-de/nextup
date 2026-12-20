"use client";
// DemoProvider's one append: every act.* ends here.
import { useCallback, type Dispatch, type SetStateAction, type TransitionStartFunction } from "react";
import { appendEvent, newId, type CaseEvent, type EventLog, type EventPayload } from "@/features/cases/events";
import type { AppEventType } from "@/features/cases/persist";
import type { State } from "@/features/cases/reducer";
import { isSampleId } from "@/features/demo/sample-data";
import type { Seed } from "@/features/demo/types";
import { DEFAULT_POST_AS, eventLabel } from "@/features/ideas/posting";
import { updateLog } from "@/lib/demo-log";
import { trackCaseEvent } from "@/lib/test-analytics";
import { appendEventAction, type AppendOutcome } from "@/server/actions/events";
import type { DemoContext } from "./DemoProvider";

type Args = {
  serverMode: boolean; slug: string; S: State; persona: DemoContext["persona"]; seed: Seed; actorUserId: string | null; log: EventLog;
  showToast: (msg: string) => void; setPending: Dispatch<SetStateAction<CaseEvent[]>>; startTransition: TransitionStartFunction;
};

export function useEmit({ serverMode, slug, S, persona, seed, actorUserId, log, showToast, setPending, startTransition }: Args) {
  // One append. Local mode writes straight to localStorage; server mode renders the event
  // optimistically (synchronously, so act.raise can return its id) and then persists it.
  // Resolves with the server's answer once it has one (at once in local mode); most callers do not wait for it.
  return useCallback((type: AppEventType, target: string | null, payload?: EventPayload, id?: string, draftId?: string): Promise<AppendOutcome> => {
    trackCaseEvent(type, payload); // a user test's funnel step; a no-op outside one (lib/test-analytics.ts)
    // The label this event goes out under, by the server's rule: a raise as the member chose (decision Q1.7), their
    // own case under the label it was raised with. In server mode the server decides again; this is the optimistic copy.
    const own = target ? S.cases.find((c) => c.id === target) : undefined;
    const poster = { role: persona.role.id, name: persona.who.name, handle: persona.who.handle ?? null, userId: actorUserId };
    const label = eventLabel(poster, { type, payload: payload ?? {} }, own, seed.postAs ?? DEFAULT_POST_AS);
    if (!serverMode) {
      updateLog(slug, (prev) => appendEvent(prev, { type, actor: label, actorUserId, target, payload }));
      return Promise.resolve({ ok: true });
    }
    const ev: CaseEvent = {
      id: id ?? newId("e"),
      ts: Date.now(),
      day: log.day,
      type,
      actor: label,
      actorUserId,
      target,
      payload: payload ?? {},
    };
    if (isSampleId(target)) {
      updateLog(slug, (prev) => ({ ...prev, events: prev.events.concat([ev]) }));
      return Promise.resolve({ ok: true });
    }
    setPending((p) => p.concat([ev]));
    return new Promise<AppendOutcome>((resolve) => startTransition(async () => {
      let res: AppendOutcome = { ok: false, error: "" };
      try {
        res = await appendEventAction({ slug, id: ev.id, type, target, payload: ev.payload, draftId });
        if (!res.ok) {
          setPending((p) => p.filter((x) => x.id !== ev.id));
          showToast(res.error);
        }
      } finally {
        resolve(res);
      }
    }));
  }, [serverMode, slug, S.cases, persona, seed.postAs, actorUserId, log.day, showToast, setPending, startTransition]);
}
