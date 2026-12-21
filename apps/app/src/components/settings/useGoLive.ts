"use client";
// State of the go-live settings: the last checks and when they ran, the switch question, the error and the
// notice, with Check again and the stage move. The server runs the checks again before a move; a refusal comes
// back with fresh checks and replaces the list.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { checkName, goLiveView } from "@/features/pilot/go-live-view";
import { blockers, type GoLiveCheck } from "@/features/pilot/go-live";
import { useT } from "@/i18n/client";
import { checkGoLiveAction, moveStageAction } from "@/server/actions/settings/go-live";
import { STAGE_LABEL } from "./goLiveLabels";

type Args = { slug: string; company: string; stage: string; checks: GoLiveCheck[] | null; checkedAt: string; notifications: boolean };
export type GoLiveState = ReturnType<typeof useGoLive>;

export function useGoLive(p: Args) {
  const t = useT();
  const router = useRouter();
  const [checks, setChecks] = useState(p.checks);
  const [at, setAt] = useState(p.checkedAt);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(p.checks ? null : t("settingsGoLive.errFailed"));
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const stageName = (x: string) => t(STAGE_LABEL[x] ?? "settingsGoLive.stageSandbox");
  const view = goLiveView({ stage: p.stage, admin: true, checks: checks ?? [], notifications: p.notifications, now: new Date() });

  const recheck = () =>
    start(async () => {
      const r = await checkGoLiveAction(p.slug);
      if (!r.ok) return setError(t("settingsGoLive.errFailed"));
      setChecks(r.data.checks); setAt(r.data.at); setError(null);
    });
  const sw = view.kind === "demo" ? undefined : view.switch;
  const move = () => {
    if (!sw) return;
    start(async () => {
      const r = await moveStageAction(p.slug, sw.to);
      setAsking(false);
      if (r.ok) {
        setError(null);
        setNotice(t(sw.to === "pilot" ? "settingsGoLive.toastPilot" : "settingsGoLive.toastSandbox", { company: p.company }));
        router.refresh(); // moving back signs everyone out: the refresh lands on the sign-in
        return;
      }
      if (r.checks) { setChecks(r.checks); setAt(new Date().toISOString()); }
      const first = r.checks ? blockers(r.checks, "pilot")[0] : undefined;
      setError(r.error === "closed" ? t("settingsSetupOpen.stageClosed") : r.error === "blocked" && first ? t("settingsGoLive.errChanged", { check: t(checkName(first)) }) : t("settingsGoLive.errFailed"));
      if (r.error === "changed") router.refresh();
    });
  };
  const ask = () => { setError(null); setNotice(null); setAsking(true); };

  return { checks, at, asking, setAsking, error, notice, pending, stageName, view, recheck, sw, move, ask };
}
