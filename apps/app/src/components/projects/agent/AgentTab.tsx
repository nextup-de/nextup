"use client";
// The Agent tab: the switch, the suggestions that wait for the person as cards (accept, edit then
// accept, dismiss with a reason) and what came of the ones answered. Every card says it was drafted with AI; nothing is sent until a person
// accepts. A closed AI gate shows no error: the tab simply has no suggestions today.
import { useTransition } from "react";
import { useShell, useWorkspace } from "@/components/workspace/contexts";
import type { AgentTab as AgentTabView, AnsweredRow, Outcome } from "@/features/agent/view";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { switchAgentAction } from "@/server/actions/agent";
import { AgentCard, KIND } from "./AgentCard";
import styles from "./Agent.module.css";

export function AgentTab({ p, view, failed }: { p: ReducedProject; view: AgentTabView; failed: boolean }) {
  const t = useT();
  const { tenant } = useWorkspace();
  const { showToast } = useShell();
  const [pending, start] = useTransition();
  // The server action ends in revalidatePath: the page refreshes itself; a refusal comes back as its sentence.
  const run = (go: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const r = await go();
      if (!r.ok && r.error) showToast(r.error);
    });
  return (
    <div className={styles.tab} data-testid="agent-tab">
      <section className={styles.block} aria-labelledby={"agent-" + p.id}>
        <h2 id={"agent-" + p.id} className={styles.title}>{t("projectAgent.title")}</h2>
        <p className={styles.hint}>{view.on ? t("projectAgent.stateOn") : t("projectAgent.stateOff")}</p>
        {view.canSwitch && (
          <span className={styles.row}>
            <button type="button" className="nh-btn nh-btn-sm" disabled={pending} onClick={() => run(() => switchAgentAction(tenant.slug, p.id, !view.on))}>
              {view.on ? t("projectAgent.switchOff") : t("projectAgent.switchOn")}
            </button>
          </span>
        )}
      </section>

      <section className={styles.block} aria-labelledby={"agent-open-" + p.id}>
        <h2 id={"agent-open-" + p.id} className={styles.title}>{t("projectAgent.openTitle")}</h2>
        {view.empty !== null && <p className={styles.hint}>{t("projectAgent.noneToday")}</p>}
        {failed && <p className={styles.hint} role="status">{t("projectAgent.loadFailed")}</p>}
        {view.open.length > 0 && (
          <ul className={styles.cards}>
            {view.open.map((c) => (
              <li key={c.id}><AgentCard c={c} busy={pending} run={run} slug={tenant.slug} /></li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.block} aria-labelledby={"agent-history-" + p.id}>
        <h2 id={"agent-history-" + p.id} className={styles.title}>{t("projectAgent.historyTitle")}</h2>
        {view.answered.length === 0 ? <p className={styles.hint}>{t("projectAgent.historyNone")}</p> : (
          <ul className={styles.history}>{view.answered.map((a) => <li key={a.id}><Past a={a} /></li>)}</ul>
        )}
      </section>
    </div>
  );
}

function outcomeLine(t: ReturnType<typeof useT>, f: (d: number) => string, o: Outcome): string {
  switch (o.type) {
    case "notice": return o.stepTitle ? t("projectAgent.outcomeNotice", { step: o.stepTitle }) : t("projectAgent.outcomeNoticeNoStep");
    case "update": return o.week !== null ? t("projectAgent.outcomeUpdate", { date: f(o.week) }) : t("projectAgent.outcomeUpdateNoWeek");
    case "step": return o.title ? t("projectAgent.outcomeStep", { title: o.title }) : t("projectAgent.outcomeStepNoTitle");
    case "dismissed": return o.why ? t("projectAgent.outcomeDismissedWhy", { why: o.why }) : t("projectAgent.outcomeDismissed");
    case "expired": return t("projectAgent.expired");
  }
}

function Past({ a }: { a: AnsweredRow }) {
  const t = useT();
  const { f } = useWorkspace();
  return (
    <div className={styles.past} data-testid="agent-past">
      <span>{outcomeLine(t, f, a.outcome)}</span>
      <span className={styles.pastMeta}>{t(KIND[a.kind])} · {f(a.day)}{a.edited ? " · " + t("projectAgent.outcomeEdited") : ""}</span>
    </div>
  );
}
