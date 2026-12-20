"use client";
// The raise page's main column (Raise.tsx): the start page, or the open idea's screen - the Idea view, the
// export, the analysis, or the chat with its dock.
import type { ReactNode } from "react";
import type { ExportAnalysis, ExportIdea } from "@/features/ideas/export";
import { greetName } from "@/features/ideas/raise";
import { insertBlock, segsContext } from "@/features/ideas/prompts";
import type { Chip } from "./RaiseComposer";
import { RaiseComposer } from "./RaiseComposer";
import { actionsOf } from "./RaiseMenu";
import { RaiseActions } from "./RaiseActions";
import { PromptBody } from "./RaisePrompts";
import { PromptAsk } from "./PromptAsk";
import type { Look } from "./PublishPreview";
import { RaiseExport } from "./RaiseExport";
import { RaiseChat } from "./RaiseChat";
import { AnalysisSheet, type AnalysisData } from "./RaiseSheets";
import { IdeaSheet } from "./IdeaSheet";
import { ScoreStrip } from "./ScoreStrip";
import { RaiseStart } from "./RaiseStart";
import type { View } from "./raisePage";
import type { chatView } from "./raiseChatView";
import type { RaiseCtx } from "./useRaisePage";
import s from "./Raise.module.css";

type Props = {
  r: RaiseCtx; shownView: View; chat: ReturnType<typeof chatView>; ideaLook: Look; fileChips: Chip[]; menu: ReactNode; dock: ReactNode;
  analysis: AnalysisData; exportIdea: ExportIdea; exportAnalysis: ExportAnalysis; go: (v: View) => void; onStart: () => void; onEditLook: (l: Look) => void;
  onAffected: (next: string[]) => void; onAddFiles: (list: FileList | null) => void; onRemoveFile: (id: string) => void;
};

export function RaiseMain({ r, shownView, chat, ideaLook, fileChips, menu, dock, analysis, exportIdea, exportAnalysis, go, onStart, onEditLook, onAffected, onAddFiles, onRemoveFile }: Props) {
  const { t, locale, script, who, now, stage, draft, follows, studio, startText, setStartText, startField, evaluating, extras, myFiles, affected, menu: open, setMenu,
    segs, setSegs, caretRef, bodyFocus, setBodyFocus, askHidden, setAskHidden, showToast, seed, published, turns, sending, setAsk, chatField } = r;
  const { byAi, msgs, lastAi, firstText, railGaps, asking } = chat;
  const cardProps = {
    affected, depts: seed.depts.map((d) => d.name), onAffected,
    files: myFiles, onAddFiles, onRemoveFile,
  };
  return stage === "start" ? (
    <RaiseStart name={greetName(who.name)} now={now}
      composer={
        <>
        {follows && <p className={s.follows} data-testid="raise-follows">{t("caseSee.followsUp", { title: follows.title })}</p>}
        <RaiseComposer value={startText} onChange={setStartText} onSubmit={onStart} fieldRef={startField} sendLabel={t("ideas.pageAskNextUp")}
          placeholder={t("ideas.pageSharePlaceholder")} canSend={startText.trim().length >= 3 && !evaluating}
          chips={fileChips}
          actions={<RaiseActions rows={actionsOf(extras, myFiles.length, affected.length, locale)} open={open?.at === "start" ? open.view : null}
            onOpen={(v) => setMenu((m) => (m?.at === "start" && m.view === v ? null : { at: "start", view: v }))} menu={menu} onAddFiles={onAddFiles} />}
          body={<PromptBody segs={segs} onSegs={setSegs} caretRef={caretRef} focus={bodyFocus} onFocus={setBodyFocus} headRef={startField} />}
          ask={!askHidden && (startText.trim() || segsContext(segs).trim()) ? <PromptAsk segs={segs} onHide={() => setAskHidden(true)}
            onAdd={(p) => { const r = insertBlock(segs, caretRef.current, p); setSegs(r.segs); setBodyFocus({ seg: r.at, on: p.custom ? "label" : "text" }); }} /> : null}
          onProblem={showToast} />
        </>
      } />
  ) : shownView === "idea" ? (
    <IdeaSheet key={draft?.id ?? "none"} initial={ideaLook} card={cardProps} locked={published} onChange={onEditLook}
      onTitle={(t) => { if (t.trim() && t.trim() !== draft?.title) void studio.save({ title: t.trim() }); }} onClose={() => go("chat")} />
  ) : shownView === "export" && draft ? (
    <RaiseExport idea={exportIdea} analysis={exportAnalysis} byAi={byAi} onBack={() => go("preview")} onClose={() => go("chat")} />
  ) : shownView === "analysis" ? (
    <AnalysisSheet ready={turns.length > 0} onClose={() => go("chat")} {...analysis} />
  ) : (
    <RaiseChat msgs={msgs} scores={lastAi ? <ScoreStrip {...analysis} onAnalysis={() => go("analysis")} /> : null} typing={!!sending && !sending.reply} slowNote={script ? null : t(sending?.step === "coaching" ? "ideas.chatSlowCoach" : "ideas.chatSlow")} error={studio.error}
      thinking={evaluating && studio.evalRun && firstText ? { run: studio.evalRun, sub: t("ideas.pageWordsFrom", { n: (firstText.match(/\S+/g) || []).length, who: who.handle ?? who.name, line: who.line }) } : null}
      gaps={railGaps} onAsk={(g) => { setAsk(g.ask); setTimeout(() => chatField.current?.focus(), 0); }}
      dock={dock} followKey={turns.length + ":" + (sending ? sending.reply.length : -1) + ":" + (draft?.id ?? "") + ":" + (asking?.id ?? "")} />
  );
}
