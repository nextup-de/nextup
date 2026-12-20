"use client";
// The setup overview (Paper: "setup-overview"): every phase with its owner, its status, what it waits
// for and a link. Used by /setup and, read-only, by /admin/setup. While something is waiting it looks
// again by itself; a hidden tab does not poll.
import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import type { SetupPhase } from "@/features/settings/setup-phases";
import { SetupRow } from "./SetupRow";
import s from "./SetupOverview.module.css";

/** The page reads a dozen tables and asks the mail relay, so it looks less often than the case lists. */
const POLL_MS = 15_000;

function usePoll(on: boolean) {
  const { refresh } = useRouter();
  useEffect(() => {
    if (!on) return;
    const tick = () => { if (document.visibilityState === "visible") refresh(); };
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [on, refresh]);
}

/**
 * `slug`: the company, where its stack admin may record "We do not use this"; null on the read-only console.
 * `after` is what a page adds below the phases: /admin/setup puts the hand-over there.
 */
export function SetupOverview({ phases, poll, ledeKey, slug = null, after }: { phases: SetupPhase[] | null; poll: boolean; ledeKey: MessageKey; slug?: string | null; after?: ReactNode }) {
  const t = useT();
  usePoll(poll);
  const done = phases?.filter((p) => p.status === "done" || p.status === "notUsed").length ?? 0;
  return (
    <section className={s.page} data-testid="setup-overview" data-polling={poll ? "" : undefined}>
      <header className={s.intro}>
        <h1 className={s.title}>{t("settingsSetupPhases.title")}</h1>
        <p className={s.lede}>{t(ledeKey)}</p>
        {phases ? <p className={s.progress} data-testid="setup-overview-progress">{t("settingsSetupPhases.progress", { done, total: phases.length })}</p> : null}
        {phases && poll ? <p className={s.watching} role="status" data-testid="setup-overview-watching">{t("settingsSetupPhases.watching")}</p> : null}
      </header>
      {phases
        ? <ol className={s.list} aria-label={t("settingsSetupPhases.phasesAria")}>{phases.map((p, i) => <SetupRow key={p.key} phase={p} n={i + 1} slug={slug} />)}</ol>
        : <p className={s.watching} role="status" data-testid="setup-overview-unreadable">{t("settingsSetupPhases.unreadable")}</p>}
      {after}
    </section>
  );
}
