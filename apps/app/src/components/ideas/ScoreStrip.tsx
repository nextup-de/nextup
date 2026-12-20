"use client";
// The dials on top of the raise chat (RaiseChat.tsx shows it, RaiseMain.tsx makes it). Props in.
import { useState } from "react";
import type { DialKey } from "@/features/ideas/raise";
import { Icon } from "./raiseIcons";
import { DialGauge } from "./DialGauge";
import type { AnalysisData } from "./RaiseSheets";
import { useT } from "@/i18n/client";
import s from "./Raise.module.css";

// The chat's five dials, pinned above the conversation and kept current: closed, they are only the rings. An open
// one says its one point, what it is based on, and leads to the full analysis. A reading the rules made says so.
export function ScoreStrip({ dials, company, sources, byAi, onAnalysis }: Pick<AnalysisData, "dials" | "company" | "sources" | "byAi"> & { onAnalysis: () => void }) {
  const t = useT();
  const [open, setOpen] = useState<DialKey | null>(null);
  const d = dials.find((x) => x.key === open && x.scored && x.value > 0) ?? null;
  const looked = d ? [...new Set(company[d.key].map((f) => f.source))] : [];
  const based = looked.length ? looked : sources.slice(0, 3).map((x) => x.name);
  return (
    <div className={s.scores} role="group" aria-label={t("ideas.chatScores")}>
      <div className={s.dialsBox}>
        <div className={s.dials}>
          {dials.map((x) => <DialGauge key={x.key} x={x} quiet open={d?.key === x.key} onToggle={() => setOpen(d?.key === x.key ? null : x.key)} />)}
        </div>
      </div>
      {!byAi && <span className={s.scoresRules}>{t("ideas.sheetRulesFound")}</span>}
      {d && (
        <div className={s.point}>
          <p className={s.pointText}>{d.note}</p>
          <div className={s.pointFoot}>
            {based.length > 0 && <span className={s.pointKey}>{t("ideas.sheetBasedOn")}</span>}
            {based.map((b) => <span key={b} className={s.cat}>{b}</span>)}
            <button type="button" className={s.pointMore} onClick={onAnalysis}>{t("ideas.sheetFullAnalysis")}<Icon name="right" size={9.75} width={2.6} /></button>
          </div>
        </div>
      )}
    </div>
  );
}
