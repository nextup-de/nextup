"use client";
// The AI side of the dashboard's idea card (OverviewIdea): the five scores, and under them the open score's reasoning
// and sources, or what the AI found.
import { useT } from "@/i18n/client";
import type { IdeaBrief } from "@/features/ideas/brief";
import s from "./Overview.module.css";
import { Block } from "./Block";
import { ScoreDials } from "./ScoreDials";
import { AiFound } from "./AiFound";

type Props = { brief: IdeaBrief; phone: boolean; openScore: number | null; setOpenScore: (i: number | null) => void; onOpenScore?: (i: number) => void };

export function OverviewAi({ brief, phone, openScore, setOpenScore, onOpenScore }: Props) {
  const t = useT();
  const score = openScore == null ? null : brief.scores[openScore];
  return (
    <div className={s.aiView}>
      <ScoreDials scores={brief.scores} phone={phone} openScore={openScore} setOpenScore={setOpenScore} onOpenScore={onOpenScore} />

      <div className={s.scorePanel} data-joined={openScore === 0 ? "left" : openScore === brief.scores.length - 1 ? "right" : undefined}>
        {score && !phone ? (
          <div className={s.scoreDetail}>
            <div className={s.scoreNote}><span className={s.dept}>{score.label}</span><p className={s.note}>{score.note}</p></div>
            {score.blocks.map((b, k) => <Block key={k} b={b} />)}
            <div className={s.sec} id="aisrc">
              <span className={s.dept}>{t("team.ideaSources")}</span>
              <div className={s.sourceCards}>
                {score.sources.map((src) => (
                  <a key={src.n} className={s.a} href="#aisrc">
                    <span className={s.fileType} data-ext={src.ext}>{src.ext}</span>
                    <span className={s.fileText}>
                      <span className={s.fileName}><span className={s.n}>{src.n}</span>{src.name}</span>
                      <span className={s.where}>{src.where}</span>
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <AiFound brief={brief} />
        )}
      </div>
    </div>
  );
}
