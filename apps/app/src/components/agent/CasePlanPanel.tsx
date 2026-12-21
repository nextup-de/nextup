"use client";
// The planning run on the case page (plan AGT, D15, D19, D25): under the case, a desk holder or manager asks the agent for a planning draft; the latest
// draft is shown labelled AI to the people who may read it, and the raiser sees only that one exists. What to show is the server's answer (loadPlanAction
// reads the viewer's rights each time); this component holds no rule. A closed gate, the flag off or the demo show nothing, never an error. Everything the
// brain wrote is shown as text, never as markup.
import { useEffect, useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { useT } from "@/i18n/client";
import { loadPlanAction, requestPlanAction, type PlanData } from "@/server/actions/agent-plan";
import { CasePlanDraft } from "./CasePlanDraft";
import styles from "./CasePlanPanel.module.css";

export function CasePlanPanel({ caseId }: { caseId: string }) {
  const { tenant, serverMode, flag } = useDemo();
  const t = useT();
  const slug = tenant.slug;
  const on = serverMode && flag("agent");
  const [data, setData] = useState<PlanData | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // The server decides what this person sees: it is asked again after every run, never on a timer.
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!on) return;
    let gone = false;
    loadPlanAction(slug, caseId).then((d) => { if (!gone) setData(d); }, () => { if (!gone) setData(null); });
    return () => { gone = true; };
  }, [on, slug, caseId, round]);

  if (!on || !data) return null;
  const ask = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await requestPlanAction(slug, caseId, crypto.randomUUID());
      if (!res.ok) setMessage(t(res.key === "planNone" ? "projectAgent.planNone" : res.key === "planWait" ? "projectAgent.planWait" : res.key));
      setRound((n) => n + 1);
    } catch {
      setMessage(t("projectAgent.planNone"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={styles.panel} data-testid="case-plan-panel" aria-busy={busy}>
      {data.panel.button && (
        <div className={styles.ask}>
          <button type="button" className={styles.button} onClick={() => void ask()} disabled={busy}>{t("projectAgent.planButton")}</button>
          <span className={styles.small}>{t("projectAgent.planRunsLeft", { count: data.panel.button.runsLeft })}</span>
        </div>
      )}
      {busy && <p className={styles.small} role="status">{t("projectAgent.planWait")}</p>}
      {message && !busy && <p className={styles.small} role="status">{message}</p>}
      {data.panel.draft === "exists" && <p className={styles.small}>{t("projectAgent.planExists")}</p>}
      {data.panel.draft === "words" && (data.draft ? <CasePlanDraft draft={data.draft} /> : data.removed ? <p className={styles.small}>{t("projectAgent.removedText")}</p> : null)}
    </section>
  );
}
