"use client";
// The AI side of the dashboard's idea card (OverviewIdea): the five scores, and under them the open score's reasoning
// and sources, or what the AI found.
import type { IdeaBrief } from "@/features/ideas/brief";
import s from "./Overview.module.css";
import { ScoreDials } from "./ScoreDials";
import { AiFound } from "./AiFound";
import { ScoreReasoning } from "./ScoreReasoning";

type Props = { brief: IdeaBrief; phone: boolean; openScore: number | null; setOpenScore: (i: number | null) => void; onOpenScore?: (i: number) => void };

export function OverviewAi({ brief, phone, openScore, setOpenScore, onOpenScore }: Props) {
  const score = openScore == null ? null : brief.scores[openScore];
  return (
    <div className={s.aiView}>
      <ScoreDials scores={brief.scores} phone={phone} openScore={openScore} setOpenScore={setOpenScore} onOpenScore={onOpenScore} />

      <div className={s.scorePanel} data-joined={openScore === 0 ? "left" : openScore === brief.scores.length - 1 ? "right" : undefined}>
        {score && !phone ? (
          <ScoreReasoning score={score} />
        ) : (
          <AiFound brief={brief} />
        )}
      </div>
    </div>
  );
}
