"use client";
// The Idea sheet over the raise chat (RaiseMain.tsx). Props in.
import { useState } from "react";
import { IdeaCard, type IdeaCardProps, type Look } from "./IdeaCard";
import { SheetFrame } from "./SheetFrame";
import { useT } from "@/i18n/client";
import pv from "./PublishPreview.module.css";

// The idea, laid out and edited as in the last look before publishing (IdeaCard.tsx). The card keeps
// its own copy while open - a line just added has no text yet, so it is not in the idea - and hands
// every change on; the page opens it afresh (a new `key`) per draft.
export function IdeaSheet({ initial, card, locked, onChange, onTitle, onClose }: {
  initial: Look; locked: boolean;
  card: Omit<IdeaCardProps, "look" | "onLook" | "onTitleDone" | "locked">;
  onChange: (l: Look) => void;
  onTitle: (title: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [look, setLook] = useState(initial);
  return (
    <SheetFrame closeLabel={t("ideas.sheetCloseIdea")} onClose={onClose}>
      {locked && (
        <div className={pv.sheetHead}>
          <span className={pv.kicker}>{t("ideas.sheetPublishedKicker")}</span>
        </div>
      )}
      <IdeaCard {...card} locked={locked} look={look} onLook={(l) => { setLook(l); if (l.title === look.title) onChange(l); }} onTitleDone={() => onTitle(look.title)} />
      {!locked && <span className={pv.sheetHint}>{t("ideas.sheetHint")}</span>}
    </SheetFrame>
  );
}
