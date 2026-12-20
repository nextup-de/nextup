"use client";
// The Dashboard's Answers line, opened: how the cases were answered, and whether the projects paid off.
import { Fold } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { PAY_KEY, type ANSWERS } from "./boardKeys";
import s from "./DashboardBoard.module.css";

type Answer = { id: (typeof ANSWERS)[number][0]; key: (typeof ANSWERS)[number][1]; n: number };

export function AnswersFold({ answerList, answerTotal, answerPct, projects }: {
  answerList: Answer[]; answerTotal: number; answerPct: number[]; projects: ReducedProject[];
}) {
  const t = useT();
  return (
    <Fold name="answers" summary={t("metrics.foldAnswers")}>
      <div className={s.pair}>
        {answerTotal > 0 && (
          <section className={s.chart} data-testid="dashboard-answers">
            <h3 className={s.chartTitle}>{t("metrics.answersTitle")}</h3>
            <div className={s.stack}>
              {answerList.map((a) => (a.n > 0 ? <span key={a.id} data-answer={a.id} style={{ flex: `${a.n} 1 0` }} /> : null))}
            </div>
            <div className={s.answerList}>
              {answerList.map((a, i) => a.n > 0 && (
                <div key={a.id} className={s.answerRow} data-answer={a.id}>
                  <span className={s.legendItem}><span className={s.dot} />{t(a.key)}</span>
                  <span className={s.num}>{answerPct[i]}%</span>
                </div>
              ))}
            </div>
          </section>
        )}
        {projects.length > 0 && (
          <section className={s.chart} data-testid="dashboard-payoff">
            <h3 className={s.chartTitle}>{t("metrics.payTitle")}</h3>
            <div className={s.answerList}>
              {projects.map((p) => (
                <div key={p.id} className={s.payRow}>
                  <span className={s.rowName}>{p.title}</span>
                  {p.verdict && <span className={s.verdict} data-verdict={p.verdict}>{t(PAY_KEY[p.verdict])}</span>}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </Fold>
  );
}
