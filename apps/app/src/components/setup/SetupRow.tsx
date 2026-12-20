"use client";
import Link from "next/link";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import type { PhaseKey, PhaseOwner, PhaseStatus, SetupPhase } from "@/features/settings/setup-phases";
import { SetupLine } from "./SetupLine";
import s from "./SetupOverview.module.css";

const PHASE: Record<PhaseKey, MessageKey> = {
  server: "settingsSetupPhases.phaseServer", signIn: "settingsSetupPhases.phaseSignIn", connectors: "settingsSetupPhases.phaseConnectors",
  context: "settingsSetupPhases.phaseContext", company: "settingsSetupPhases.phaseCompany", open: "settingsSetupPhases.phaseOpen",
};
const OWNER: Record<PhaseOwner, MessageKey> = {
  nextupAndIt: "settingsSetupPhases.ownerNextupAndIt", customerIt: "settingsSetupPhases.ownerCustomerIt", system: "settingsSetupPhases.ownerSystem",
  pilotLead: "settingsSetupPhases.ownerPilotLead", customerAdmin: "settingsSetupPhases.ownerCustomerAdmin",
};
const STATUS: Record<PhaseStatus, MessageKey> = {
  done: "settingsSetupPhases.statusDone", yourTurn: "settingsSetupPhases.statusYourTurn", waiting: "settingsSetupPhases.statusWaiting",
  problem: "settingsSetupPhases.statusProblem", notUsed: "settingsSetupPhases.statusNotUsed",
};

function actionOf(phase: SetupPhase): MessageKey {
  if (!phase.canAct) return "settingsSetupPhases.actionView";
  if (phase.status === "problem") return "settingsSetupPhases.actionFix";
  return phase.status === "yourTurn" ? "settingsSetupPhases.actionContinue" : "settingsSetupPhases.actionView";
}

/** One phase: its number, name, status and owner, its lines, and the link to it. */
export function SetupRow({ phase, n, slug }: { phase: SetupPhase; n: number; slug: string | null }) {
  const t = useT();
  // "Your turn" is only true for someone who can do it. Everyone else sees that it is open.
  const status = phase.status === "yourTurn" && !phase.canAct ? "settingsSetupPhases.statusOpen" : STATUS[phase.status];
  const urgent = phase.canAct && (phase.status === "yourTurn" || phase.status === "problem");
  return (
    <li className={s.row} data-testid={`setup-phase-${phase.key}`} data-status={phase.status} data-can-act={phase.canAct ? "" : undefined}>
      <span className={s.number} aria-hidden="true">{phase.status === "done" ? "✓" : n}</span>
      <div className={s.body}>
        <div className={s.head}>
          <h2 className={s.name}>{t(PHASE[phase.key])}</h2>
          <span className={s.status} data-testid="setup-phase-status">{t(status)}</span>
        </div>
        <p className={s.owner}>{t("settingsSetupPhases.ownerLabel", { owner: t(OWNER[phase.owner]) })}</p>
        <ul className={s.lines}>{phase.lines.map((l) => <SetupLine key={l.key} line={l} slug={phase.canAct ? slug : null} />)}</ul>
      </div>
      <div className={s.end}>
        {/* No prefetch: this page refreshes itself, and every link leads to a page that reads a lot. */}
        {phase.href ? <Link prefetch={false} className={urgent ? s.primary : s.quiet} href={phase.href} data-testid="setup-phase-link">{t(actionOf(phase))}</Link> : null}
      </div>
    </li>
  );
}
