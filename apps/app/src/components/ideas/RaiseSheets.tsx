"use client";
// The two sheets that open over the chat: the idea itself (edited in place, the same card as the publish
// preview's) and the AI analysis - five dials with their reasoning, what was found, similar ideas, reviewers
// and sources. The dials also stand on top of the chat, folded (ScoreStrip, RaiseChat.tsx). Props in.
// Here the analysis sheet and its data; the parts have a file each: IdeaSheet, AnalysisBody, ScoreStrip, DialGauge, SheetFrame.
import type { CompanyFact } from "@/features/ideas/company-read";
import type { Advice, Dial, DialKey } from "@/features/ideas/raise";
import { SheetFrame } from "./SheetFrame";
import { AnalysisBody } from "./AnalysisBody";
import { useT } from "@/i18n/client";
import s from "./Raise.module.css";

export type Similar = { title: string; status: string; where: string; by?: string; href: string | null }; // by: who raised it
export type Reviewer = { initials: string; name: string; role: string; why: string };
export type Source = { name: string; where: string; ext: "IDEA" | "DATA" | "DOC" };

// What the analysis shows in its own sheet; its dials also stand on top of the chat (ScoreStrip).
export type AnalysisData = {
  dials: Dial[]; company: Record<DialKey, CompanyFact[]>; // what was looked up across the company, per dial
  summary: string; advice: Advice; pattern: string; cats: string[];
  similar: Similar[]; reviewers: Reviewer[]; sources: Source[];
  byAi: boolean; // false: no model answered, this is the keyword benchmark, and the page says so
};

export function AnalysisSheet({ ready, onClose, ...a }: AnalysisData & { ready: boolean; onClose: () => void }) {
  const t = useT();
  if (!ready) {
    return (
      <SheetFrame closeLabel={t("ideas.sheetCloseAnalysis")} onClose={onClose}>
        <div className={s.anEmpty}>
          <h2 className={`${s.anEmptyTitle} ${s.heading}`}>{t("ideas.sheetNoAnalysis")}</h2>
          <p className={s.anEmptyText}>{t("ideas.sheetNoAnalysisText")}</p>
          <button type="button" className={s.blackPill} onClick={onClose}>{t("ideas.sheetStartGrilling")}</button>
        </div>
      </SheetFrame>
    );
  }
  return <SheetFrame closeLabel={t("ideas.sheetCloseAnalysis")} onClose={onClose} an><AnalysisBody {...a} /></SheetFrame>;
}
