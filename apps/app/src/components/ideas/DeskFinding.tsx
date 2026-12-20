"use client";
// The window while NextUp finds the desks for an idea (Raise.tsx; the desks then open in RaisePublish.tsx). Props in, JSX out.
import { useT } from "@/i18n/client";
import { EvalOrb } from "@/components/dashboard/team/EvalOrb";
import { useReducedMotion } from "@/lib/use-media";
import type { Work } from "./RaisePublish";
import s from "./Raise.module.css";

// "Choose a desk" pressed: while NextUp reads the idea, asks the router, checks the org chart and ranks the desks,
// a window in the middle says so - the first evaluation's card (Evaluating, RaiseStart.tsx), its steps as bars.
// The desks then open in their own window (DeskDialog).
export function DeskFinding({ work, steps }: { work: Work; steps: string[] }) {
  const t = useT();
  const reduced = useReducedMotion();
  const at = Math.max(0, steps.indexOf(work.label));
  return (
    <div className={s.dlgWrap}>
      <div className={s.dlgScrim} aria-hidden="true" />
      <section className={s.eval} data-find="" role="dialog" aria-modal="true" aria-labelledby="find-title" aria-busy="true" data-testid="raise-finding">
        <span className={s.orb} aria-hidden="true"><EvalOrb state={work.orb} size={78} paused={reduced} /></span>
        <h2 id="find-title" className={`${s.evalTitle} ${s.heading}`}>{t("ideas.publishFinding")}</h2>
        <div className={s.evalLine} role="status"><span className={s.evalStep}>{work.label}</span><span className={s.evalCount}>{at + 1} / {steps.length}</span></div>
        <div className={s.evalBars} aria-hidden="true">{steps.map((x, k) => (
          <span key={x} className={s.evalBar} data-s={k < at ? "done" : k === at ? "now" : undefined}><i className={s.evalFill} /></span>
        ))}</div>
      </section>
    </div>
  );
}
