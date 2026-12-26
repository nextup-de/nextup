"use client";
import { useState } from "react";
import type { IdeaBrief } from "@/features/ideas/brief";
import styles from "./IdeaDetail.module.css";
import { avatarTone } from "@/lib/avatar";
import { useT } from "@/i18n/client";
import { faceInitials } from "@/lib/utils/format";
import type { FeedEntry } from "@/components/cases/IdeaParts";
import { PersonCard } from "./PersonCard";

// Supporters, comments, and the comment box (live when `onComment` is given). A commenter on the org
// chart opens their card: as a popover here (`open` = which one), or wherever `onPerson` sends it
// (the phone's sheet).
export function FeedBody({ brief, feed, open = null, onPerson, onComment }: { brief: IdeaBrief; feed: FeedEntry[]; open?: number | null; onPerson?: (i: number) => void; onComment?: (text: string) => void }) {
  const t = useT();
  const [draft, setDraft] = useState("");
  const post = () => { const t = draft.trim(); if (!t || !onComment) return; onComment(t); setDraft(""); };
  return (
    <>
      {/* How the feed reads, once somebody stands behind it or wrote; the number of comments is on the fold. */}
      {(brief.feed.supporters > 0 || feed.length > 0) && <span className={styles.sentiment}>{brief.feed.sentiment}</span>}
      {feed.map((c, i) => (
        <div key={i} className={styles.comment}>
          {c.person && onPerson ? (
            <span className={styles.commentWho} data-aff="1">
              <button type="button" className={styles.commentPerson} onClick={() => onPerson(i)} aria-expanded={open === i} title={t("leader.viewPerson", { name: c.name })}>
                <span className={styles.commentAvatar} data-avatar={avatarTone(c.name)}>{faceInitials(c.name)}</span>
              </button>
              {open === i && <div className={styles.pop}><PersonCard p={c.person} /></div>}
            </span>
          ) : (
            <span className={styles.commentAvatar} data-mine={c.mine ? "true" : undefined} data-avatar={c.mine ? undefined : avatarTone(c.name)}>{c.mine ? t("leader.me") : faceInitials(c.name)}</span>
          )}
          <div className={styles.commentBody}>
            <div className={styles.commentHead}>
              {c.person && onPerson
                ? <button type="button" className={`${styles.commentName} ${styles.nameBtn}`} onClick={() => onPerson(i)} data-aff="1">{c.name}</button>
                : <span className={styles.commentName}>{c.name}</span>}
              <span className={styles.small}>{c.when}</span>
            </div>
            <span className={styles.small}>{c.role}</span>
            <span className={styles.commentText}>{c.text}</span>
          </div>
        </div>
      ))}
      <div className={styles.compose}>
        {onComment ? (
          <>
            <input className={styles.input} placeholder={t("leader.addComment")} aria-label={t("leader.addComment")} value={draft} onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); post(); } }} />
            <button type="button" className={styles.post} data-live={draft.trim() ? "true" : undefined} onClick={post} disabled={!draft.trim()}>{t("leader.post")}</button>
          </>
        ) : (
          <>
            <input className={styles.input} placeholder={t("leader.addComment")} disabled title={t("leader.commentsSoon")} aria-label={t("leader.addComment")} />
            <button type="button" className={styles.post} disabled>{t("leader.post")}</button>
          </>
        )}
      </div>
    </>
  );
}
