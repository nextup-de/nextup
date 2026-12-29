"use client";
// Idea | AI (Paper "KEEP · Inbox idea · steps open", "· AI reading"; Kevin, 1 Dec 2026): the idea as raised stands open under its tab,
// what the AI found under the other; the comments and what happened stay folded below (DESIGN_RULES §9).
import type { ReactNode } from "react";
import type { IdeaBrief } from "@/features/ideas/brief";
import { useT } from "@/i18n/client";
import { AiBrief } from "./AiBrief";
import { DeptChip } from "./DeptChip";
import { BriefFacts } from "../shared/BriefFacts";
import { BriefFiles } from "../shared/BriefFiles";
import { BRIEF } from "./briefStyles";
import { Sparkle } from "./ideaIcons";
import { PersonChip } from "./PersonChip";
import { ScoreRows } from "./ScoreRows";
import type { OpenCard } from "./useOpenCard";
import styles from "./IdeaDetail.module.css";

export type IdeaTab = "idea" | "ai" | "feed" | "history";
/** On a phone the cards beside the idea become two more tabs, Feed and History (Paper "Phone · Inbox idea"). */
export type PhoneTabs = { feed: ReactNode; history: ReactNode };

export function IdeaTabList({ tab, onTab, score, comments, phone }: {
  tab: IdeaTab; onTab: (tab: IdeaTab) => void; score: number | null; comments: number; phone: boolean;
}) {
  const t = useT();
  const props = (own: IdeaTab) => ({ own, on: tab === own, onTab });
  return (
    <div className={styles.tabs} role="tablist" aria-label={t("team.ideaShow")}>
      <TabButton {...props("idea")}>{t("team.ideaTab")}</TabButton>
      <TabButton {...props("ai")}>
        <Sparkle size={11} />{t("team.ideaTabAi")}{score !== null ? <span className={styles.tabScore}>{score}</span> : null}
      </TabButton>
      {phone && <>
        <TabButton {...props("feed")} phone>{t("inbox.sideFeedTab")}{comments > 0 ? <span className={styles.tabScore}>{comments}</span> : null}</TabButton>
        <TabButton {...props("history")} phone>{t("inbox.sideHistoryTitle")}</TabButton>
      </>}
    </div>
  );
}

function TabButton({ own, on, onTab, phone = false, children }: {
  own: IdeaTab; on: boolean; onTab: (tab: IdeaTab) => void; phone?: boolean; children: ReactNode;
}) {
  return (
    <button type="button" role="tab" className={phone ? `${styles.tab} ${styles.phoneTab}` : styles.tab} aria-selected={on}
      onClick={() => onTab(own)} data-testid={`idea-tab-${own}`}>
      {children}
    </button>
  );
}

type BodyProps = { brief: IdeaBrief; card: OpenCard };

/** What stands under the tab that is open. `uid`: the page's own prefix for the ids of the sources. */
export function IdeaTabBody({ tab, phoneTabs, uid, brief, card }: BodyProps & { tab: IdeaTab; phoneTabs?: PhoneTabs; uid: string }) {
  if (phoneTabs && (tab === "feed" || tab === "history")) {
    return <div className={`${styles.tabBody} ${styles.phoneTab}`} role="tabpanel">{phoneTabs[tab]}</div>;
  }
  if (tab === "ai") {
    return (
      <div className={styles.tabBody} role="tabpanel" data-name="ai">
        <AiBrief brief={brief} srcId={uid + "-ai"}><ScoreRows scores={brief.scores} srcId={uid + "-score"} /></AiBrief>
      </div>
    );
  }
  const hasAffects = brief.depts.length > 0 || brief.people.length > 0;
  const hasContext = !!brief.context || brief.prompts.length > 0;
  const hasFiles = brief.files.length > 0;
  if (!hasAffects && !hasContext && !hasFiles) return null;
  return (
    <div className={styles.tabBody} role="tabpanel">
      {hasAffects && <Affects brief={brief} card={card} />}
      {hasContext && <Context brief={brief} />}
      {hasFiles && <Attachments files={brief.files} />}
    </div>
  );
}

function Affects({ brief, card }: BodyProps) {
  const t = useT();
  const author = brief.author.name;
  return (
    <div className={`${styles.section} ${styles.affects}`}>
      <span className={styles.label}>{t("leader.affects")}</span>
      <div className={styles.chips}>
        {brief.depts.map((d) => {
          const key = "d:" + d.id;
          const on = card.open === key;
          const member = on ? card.member : null;
          return <DeptChip key={d.id} d={d} on={on} member={member} author={author} onToggle={() => card.toggle(key)} onMember={card.setMember} />;
        })}
        {brief.people.map((p) => {
          const key = "p:" + p.name;
          return <PersonChip key={p.name} p={p} on={card.open === key} author={author} onToggle={() => card.toggle(key)} />;
        })}
      </div>
    </div>
  );
}

function Context({ brief: { context, prompts } }: { brief: IdeaBrief }) {
  const t = useT();
  return (
    <div className={styles.section}>
      <span className={styles.label}>{t("leader.context")}</span>
      {context && <p className={styles.para}>{context}</p>}
      {prompts.length > 0 && <BriefFacts rows={prompts.map((p) => ({ k: p.label, v: p.text }))} c={BRIEF} />}
    </div>
  );
}

function Attachments({ files }: Pick<IdeaBrief, "files">) {
  const t = useT();
  return (
    <div className={styles.section}>
      <span className={styles.label}>{t("leader.attachments")}</span>
      <BriefFiles files={files.map((f) => ({ name: f.name, ext: f.ext, shown: f.short, meta: f.size }))} c={BRIEF} />
    </div>
  );
}
