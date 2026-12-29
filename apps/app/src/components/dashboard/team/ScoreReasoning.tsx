"use client";
// One score opened: what it says, the reasoning and the sources. On the AI side of the idea card (OverviewAi), or in the phone's sheet
// (OverviewPhone), where the sources are set apart by a line and lead nowhere: they are all in view.
import { useT } from "@/i18n/client";
import type { IdeaBrief } from "@/features/ideas/brief";
import { BriefBlocks } from "../shared/BriefBlocks";
import { BRIEF } from "./briefStyles";
import s from "./Overview.module.css";

export function ScoreReasoning({ score, phone = false }: { score: IdeaBrief["scores"][number]; phone?: boolean }) {
  const t = useT();
  const Card = phone ? "span" : "a";
  return (
    <div className={s.scoreDetail}>
      <div className={s.scoreNote}><span className={s.dept}>{score.label}</span><p className={s.note}>{score.note}</p></div>
      <BriefBlocks blocks={score.blocks} srcId="aisrc" barRow={s.barRow} upTitle={t("team.ideaPullingUp")} downTitle={t("team.ideaHoldingBack")} c={BRIEF} />
      <div className={phone ? s.phoneSources : s.sec} id={phone ? undefined : "aisrc"}>
        <span className={s.dept}>{t("team.ideaSources")}</span>
        <div className={s.sourceCards}>
          {score.sources.map((src) => (
            <Card key={src.n} className={s.a} href={phone ? undefined : "#aisrc"}>
              <span className={s.fileType} data-ext={src.ext}>{src.ext}</span>
              <span className={s.fileText}>
                <span className={s.fileName}><span className={s.n}>{src.n}</span>{src.name}</span>
                <span className={s.where}>{src.where}</span>
              </span>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
