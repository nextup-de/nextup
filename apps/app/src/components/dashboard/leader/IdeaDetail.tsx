"use client";
// One item opened from the inbox (DESIGN_RULES §9): who raised it with one due chip, the title, the text (three lines,
// more on demand) and one line of advice. Everything else waits in a fold: Details (who it affects, the context, the
// files), What the AI found (the five scores and their reasoning, reviewers, pattern, sources), Comments and What
// happened. Beside it "Your move". Props in, JSX out - the brief comes from features/ideas/brief.ts and every move goes
// back up through onDecide, which opens the existing input sheets. Local state is view state only: which popover and which tab is open.
import { useId, useState, type ReactNode } from "react";
import { Fold } from "@/components/ui/elements";
import { YourMove, type Moves } from "@/components/cases/YourMove";
import { deskMoves, type IdeaProps } from "@/components/cases/IdeaParts";
import { Clamped } from "./Clamped";
import { FeedBody } from "./FeedBody";
import { IdeaHead } from "./IdeaHead";
import { IdeaTabBody, IdeaTabList, type IdeaTab, type PhoneTabs } from "./IdeaTabs";
import { Sparkle } from "./ideaIcons";
import { useOpenCard, type OpenCard } from "./useOpenCard";
import styles from "./IdeaDetail.module.css";
import { useT } from "@/i18n/client";

type DetailProps = IdeaProps & {
  /** The steps before the desk's yes (components/cases/IdeaSteps), above the idea in its column (Paper "KEEP · Inbox idea"). */
  steps?: ReactNode;
  /** The cards under Your move (components/cases/IdeaSide: From the feed, History; Paper "KEEP · Inbox idea · steps open"). */
  side?: ReactNode;
  phoneTabs?: PhoneTabs;
};

export function IdeaDetail({ idea, brief, status, advice, feed, onDecide, onComment, onClose, moves: stepMoves, wait, steps, side, phoneTabs }: DetailProps) {
  const uid = useId();
  const openCard = useOpenCard();
  const [tab, setTab] = useState<IdeaTab>("idea");
  const moves = stepMoves ?? deskMoves(brief, onDecide);

  const card = (
    <article className={`${styles.card} ${styles.main}`}>
      <IdeaHead idea={idea} author={brief.author} card={openCard} onClose={onClose} />
      <h1 className={styles.title}>{idea.title}</h1>
      <Clamped text={brief.description} />
      {advice ? <p className={styles.advice} data-testid="idea-advice"><Sparkle size={12} /><span>{advice}</span></p> : null}
      <IdeaTabList tab={tab} onTab={setTab} score={brief.score} comments={feed.length} phone={!!phoneTabs} />
      <IdeaTabBody tab={tab} phoneTabs={phoneTabs} uid={uid} brief={brief} card={openCard} />
      <IdeaFolds brief={brief} feed={feed} happened={status?.lines ?? []} card={openCard} onComment={onComment} open={noMoves(moves) && !!onComment} />
    </article>
  );
  return (
    <div className={styles.detail}>
      {steps ? <div className={styles.mainCol}>{steps}{card}</div> : card}

      <aside className={styles.side}>
        <YourMove status={wait ?? status?.label} quote={status?.quote} lines={status?.changed ? [status.changed] : []} moves={moves} bar={stepMoves !== undefined} />
        {side && <div className={styles.sideCards}>{side}</div>}
      </aside>
    </div>
  );
}

const noMoves = (m: Moves) => !m.primary && m.quiet.length === 0 && m.more.length === 0;

/**
 * The comments and what happened. `open`: the viewer has no move of their own (a view asked of them), so commenting is what they have to do
 * now and that fold stands open.
 */
function IdeaFolds({ brief, feed, happened, card, onComment, open }: Pick<IdeaProps, "brief" | "feed" | "onComment"> & {
  happened: string[]; card: OpenCard; open: boolean;
}) {
  const t = useT();
  const person = card.open?.startsWith("f:") ? Number(card.open.slice(2)) : null;
  return (
    <div className={styles.folds}>
      <Fold summary={t("leader.commentsFold")} meta={feed.length > 0 ? feed.length : undefined} name="comments" open={open}>
        <FeedBody brief={brief} feed={feed} open={person} onPerson={(i) => card.toggle("f:" + i)} onComment={onComment} />
      </Fold>
      {happened.length > 0 && (
        <Fold summary={t("leader.whatHappened")} name="happened">
          <ul className={styles.happened}>{happened.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </Fold>
      )}
    </div>
  );
}
