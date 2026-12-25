"use client";
// The dev panel's tools: reset, delete what was added, add a sample project, copy the seed snippet.
import { useCallback, type TransitionStartFunction } from "react";
import { newId } from "@/features/cases/events";
import type { State } from "@/features/cases/reducer";
import { exportSnippet } from "@/features/cases/selectors";
import { isSampleId } from "@/lib/utils/sample-id";
import { isAddedSample, sampleProjectEvents } from "@/features/demo/sample-project";
import type { T } from "@/i18n";
import { setPrefs } from "@/lib/browser-prefs";
import { resetLog, updateLog } from "@/lib/local-log";
import { clearShots, dropShots } from "@/lib/shots";
import { deleteAddedAction, resetCompanyAction } from "@/server/actions/events";
import type { Viewer, Pop, Sheet } from "@/components/workspace/types";
import type { useEmit } from "@/components/workspace/useEmit";

type Args = {
  slug: string; serverMode: boolean; S: State; t: T; actorUserId: string | null; persona: Viewer["persona"]; emit: ReturnType<typeof useEmit>;
  setQ: (q: string) => void; setPop: (p: Pop | null) => void; setSheet: (s: Sheet | null) => void; showToast: (msg: string) => void;
  startTransition: TransitionStartFunction;
};

export function useDemoToolbox({ slug, serverMode, S, t, actorUserId, persona, emit, setQ, setPop, setSheet, showToast, startTransition }: Args) {
  const resetDemo = useCallback(() => {
    clearShots(slug);
    setQ(""); setPop(null); setSheet(null);
    if (serverMode) {
      updateLog(slug, (prev) => ({ ...prev, events: prev.events.filter((e) => !isSampleId(e.target)) }));
      // Shared: this resets the company for everyone looking at it, not just this browser.
      startTransition(async () => {
        const res = await resetCompanyAction(slug);
        showToast(res.ok ? t("dashboard.providerResetShared") : res.error);
      });
      return;
    }
    resetLog(slug);
    setPrefs(slug, { leadAs: null });
    showToast(t("dashboard.providerResetLocal"));
  }, [slug, showToast, serverMode, t, setQ, setPop, setSheet, startTransition]);

  // Dev panel: drop the cases raised in this browser (and everything done to them); seed cases and
  // what was done to them stay. A log purge, not an event - it only exists for the demo.
  const deleteAdded = useCallback(() => {
    const ids = new Set(S.cases.filter((c) => !c.seed).map((c) => c.id));
    if (!ids.size) { showToast(t("dashboard.providerNothingDelete")); return; }
    const said = t("dashboard.providerDeleted", { count: ids.size });
    dropShots(slug, ids);
    setSheet(null);
    // Sample projects added from the dev panel live in this browser only: drop them here, the server never had them.
    if (serverMode && [...ids].some(isAddedSample)) updateLog(slug, (prev) => ({ ...prev, events: prev.events.filter((e) => !isAddedSample(e.target)) }));
    const server = [...ids].filter((id) => !isAddedSample(id));
    if (serverMode) {
      if (server.length === 0) { showToast(said); return; }
      startTransition(async () => {
        const res = await deleteAddedAction(slug, server);
        showToast(res.ok ? said : res.error);
      });
      return;
    }
    updateLog(slug, (prev) => ({ ...prev, events: prev.events.filter((e) => !(e.target && ids.has(e.target))) }));
    showToast(said);
  }, [S, slug, showToast, serverMode, t, setSheet, startTransition]);

  // Dev panel: one more running sample project, from an idea the viewer raised; its events stay in this browser.
  const addSampleProject = useCallback(() => {
    const n = S.cases.filter((c) => isAddedSample(c.id)).length;
    const { projectId, events } = sampleProjectEvents(n, newId("x"), { userId: actorUserId, name: persona.who.name });
    for (const e of events) void emit(e.type, e.target, e.payload);
    return projectId;
  }, [S, actorUserId, persona.who.name, emit]);

  // Session-created cases as seed rows (with their history) for src/features/demo/seed.ts.
  const copySnippet = useCallback(() => {
    const txt = exportSnippet(S);
    const n = S.cases.filter((c) => !c.seed).length;
    if (!txt) { showToast(t("dashboard.providerNothingCopy")); return; }
    const done = () => showToast(t("dashboard.providerCopied", { count: n }));
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).then(done, () => window.prompt(t("dashboard.providerCopyPrompt"), txt));
    else window.prompt(t("dashboard.providerCopyPrompt"), txt);
  }, [S, showToast, t]);

  return { resetDemo, deleteAdded, addSampleProject, copySnippet };
}
