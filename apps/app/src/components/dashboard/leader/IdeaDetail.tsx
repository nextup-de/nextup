"use client";
// One item opened from the inbox (DESIGN_RULES §9): who raised it with one due chip, the title, the text (three lines,
// more on demand) and one line of advice. Everything else waits in a fold: Details (who it affects, the context, the
// files), What the AI found (the five scores and their reasoning, reviewers, pattern, sources), Comments and What
// happened. Beside it "Your move". Props in, JSX out - the brief comes from features/ideas/brief.ts and every move goes
// back up through onDecide, which opens the existing input sheets. Local state is view state only: which popover is open.
import { useEffect, useId, useState } from "react";
import { Fold } from "@/components/ui/elements";
import { YourMove } from "@/components/inbox/YourMove";
import { deskMoves, type IdeaProps } from "./IdeaParts";
import { AiBrief } from "./AiBrief";
import { Clamped } from "./Clamped";
import { DeptChip } from "./DeptChip";
import { FeedBody } from "./FeedBody";
import { FileRows } from "./FileRows";
import { Sparkle } from "./ideaIcons";
import { PanelRow } from "./PanelRow";
import { PersonCard } from "./PersonCard";
import { PersonChip } from "./PersonChip";
import { ScoreRows } from "./ScoreRows";
import styles from "./IdeaDetail.module.css";
import { avatarTone } from "@/lib/avatar";
import { useT } from "@/i18n/client";
import { faceInitials } from "@/lib/utils/format";

;

/** `steps`: the steps before the desk's yes (components/cases/IdeaSteps), above the idea in its column (Paper "KEEP · Inbox idea"). */
/** `side`: the cards under Your move (components/cases/IdeaSide: From the feed, History; Paper "KEEP · Inbox idea · steps open"). */
/** `phoneTabs`: on a phone the cards beside the idea become two more tabs, Feed and History (Paper "Phone · Inbox idea"). */
export function IdeaDetail({ idea, brief, status, advice, feed, onDecide, onComment, onClose, moves: stepMoves, wait, steps, side, phoneTabs }: IdeaProps & { steps?: React.ReactNode; side?: React.ReactNode; phoneTabs?: { feed: React.ReactNode; history: React.ReactNode } }) {
  const t = useT();
  const uid = useId();
  const [aff, setAff] = useState<string | null>(null); // "author" | "d:<dept id>" | "p:<name>" | "f:<feed index>"
  const [member, setMember] = useState<string | null>(null);

  // A click outside a chip or its popover closes it; Escape closes it before the inbox hears it.
  useEffect(() => {
    if (!aff) return;
    const onDown = (e: MouseEvent) => { if (!(e.target instanceof Element && e.target.closest("[data-aff]"))) { setAff(null); setMember(null); } };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); setAff(null); setMember(null); } };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey, true); };
  }, [aff]);

  const toggle = (key: string) => { setAff((a) => (a === key ? null : key)); setMember(null); };
  const hasAffects = brief.depts.length > 0 || brief.people.length > 0;
  const hasDetails = hasAffects || !!brief.context || brief.prompts.length > 0 || brief.files.length > 0;
  const moves = stepMoves ?? deskMoves(brief, onDecide);
  // With no move of their own (a view asked of them), commenting is what the viewer has to do now: that fold stands open.
  const commentIsTheMove = !moves.primary && moves.quiet.length === 0 && moves.more.length === 0 && !!onComment;
  const happened = status?.lines ?? [];
  const [mode, setMode] = useState<"idea" | "ai" | "feed" | "history">("idea");

  const card = (
        <article className={`${styles.card} ${styles.main}`}>
          <div className={styles.head}>
            <div className={styles.authorWrap} data-aff="1">
              <button type="button" className={styles.author} data-on={aff === "author" ? "true" : undefined} onClick={() => toggle("author")} title={t("leader.viewPerson", { name: brief.author.name })} aria-expanded={aff === "author"}>
                <span className={styles.authorAvatar} data-avatar={avatarTone(brief.author.name)}>{faceInitials(brief.author.name)}</span>
                <span className={styles.authorText}>
                  <span className={styles.authorName}>{brief.author.name}</span>
                  <span className={styles.authorLine}>{t("leader.authorLine", { role: brief.author.role, raised: idea.raised })}</span>
                </span>
              </button>
              {aff === "author" && <div className={styles.pop}><PersonCard p={brief.author} /></div>}
            </div>
            <span className={styles.badge} data-tone={idea.tone}>{idea.badge}</span>
            <button type="button" className={styles.close} onClick={onClose} title={t("leader.backToInbox")} aria-label={t("leader.backToInbox")}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          <h1 className={styles.title}>{idea.title}</h1>
          <Clamped text={brief.description} />
          {advice ? <p className={styles.advice} data-testid="idea-advice"><Sparkle size={12} /><span>{advice}</span></p> : null}

          {/* Idea | AI (Paper "KEEP · Inbox idea · steps open", "· AI reading"; Kevin, 1 Dec 2026): the idea as raised stands open under its tab,
              what the AI found under the other; the comments and what happened stay folded below (DESIGN_RULES §9). */}
          <div className={styles.tabs} role="tablist" aria-label={t("team.ideaShow")}>
            <button type="button" role="tab" className={styles.tab} aria-selected={mode === "idea"} onClick={() => setMode("idea")} data-testid="idea-tab-idea">{t("team.ideaTab")}</button>
            <button type="button" role="tab" className={styles.tab} aria-selected={mode === "ai"} onClick={() => setMode("ai")} data-testid="idea-tab-ai"><Sparkle size={11} />{t("team.ideaTabAi")}{brief.score !== null ? <span className={styles.tabScore}>{brief.score}</span> : null}</button>
            {phoneTabs && <>
              <button type="button" role="tab" className={`${styles.tab} ${styles.phoneTab}`} aria-selected={mode === "feed"} onClick={() => setMode("feed")} data-testid="idea-tab-feed">{t("inbox.sideFeedTab")}{feed.length > 0 ? <span className={styles.tabScore}>{feed.length}</span> : null}</button>
              <button type="button" role="tab" className={`${styles.tab} ${styles.phoneTab}`} aria-selected={mode === "history"} onClick={() => setMode("history")} data-testid="idea-tab-history">{t("inbox.sideHistoryTitle")}</button>
            </>}
          </div>
          {mode === "feed" && phoneTabs ? <div className={`${styles.tabBody} ${styles.phoneTab}`} role="tabpanel">{phoneTabs.feed}</div>
            : mode === "history" && phoneTabs ? <div className={`${styles.tabBody} ${styles.phoneTab}`} role="tabpanel">{phoneTabs.history}</div>
            : mode === "idea" || mode === "feed" || mode === "history" ? (hasDetails && <div className={styles.tabBody} role="tabpanel">
              {hasAffects && (
                <div className={`${styles.section} ${styles.affects}`}>
                  <span className={styles.label}>{t("leader.affects")}</span>
                  <div className={styles.chips}>
                    {brief.depts.map((d) => <DeptChip key={d.id} d={d} on={aff === "d:" + d.id} member={aff === "d:" + d.id ? member : null} author={brief.author.name} onToggle={() => toggle("d:" + d.id)} onMember={setMember} />)}
                    {brief.people.map((p) => <PersonChip key={p.name} p={p} on={aff === "p:" + p.name} author={brief.author.name} onToggle={() => toggle("p:" + p.name)} />)}
                  </div>
                </div>
              )}
              {(brief.context || brief.prompts.length > 0) && (
                <div className={styles.section}>
                  <span className={styles.label}>{t("leader.context")}</span>
                  {brief.context && <p className={styles.para}>{brief.context}</p>}
                  {brief.prompts.length > 0 && <dl className={styles.panel}>{brief.prompts.map((p) => <PanelRow key={p.label} k={p.label}>{p.text}</PanelRow>)}</dl>}
                </div>
              )}
              {brief.files.length > 0 && (
                <div className={styles.section}>
                  <span className={styles.label}>{t("leader.attachments")}</span>
                  <FileRows files={brief.files} />
                </div>
              )}
          </div>) : (
            <div className={styles.tabBody} role="tabpanel" data-name="ai">
              <AiBrief brief={brief} srcId={uid + "-ai"}><ScoreRows scores={brief.scores} srcId={uid + "-score"} /></AiBrief>
            </div>
          )}

          <div className={styles.folds}>
            <Fold summary={t("leader.commentsFold")} meta={feed.length > 0 ? feed.length : undefined} name="comments" open={commentIsTheMove}>
              <FeedBody brief={brief} feed={feed} open={aff?.startsWith("f:") ? Number(aff.slice(2)) : null} onPerson={(i) => toggle("f:" + i)} onComment={onComment} />
            </Fold>
            {happened.length > 0 && (
              <Fold summary={t("leader.whatHappened")} name="happened">
                <ul className={styles.happened}>{happened.map((l, i) => <li key={i}>{l}</li>)}</ul>
              </Fold>
            )}
          </div>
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
