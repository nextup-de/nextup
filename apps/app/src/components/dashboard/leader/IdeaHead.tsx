"use client";
import { avatarTone } from "@/lib/avatar";
import { useT } from "@/i18n/client";
import { faceInitials } from "@/lib/utils/format";
import type { IdeaProps } from "@/components/cases/IdeaParts";
import { PersonCard } from "./PersonCard";
import type { OpenCard } from "./useOpenCard";
import styles from "./IdeaDetail.module.css";

/** Who raised it, with their card, one due chip, and the way back to the inbox. */
export function IdeaHead({ idea, author, card, onClose }: Pick<IdeaProps, "idea" | "onClose"> & { author: IdeaProps["brief"]["author"]; card: OpenCard }) {
  const t = useT();
  const open = card.open === "author";
  return (
    <div className={styles.head}>
      <div className={styles.authorWrap} data-aff="1">
        <button type="button" className={styles.author} data-on={open ? "true" : undefined} onClick={() => card.toggle("author")}
          title={t("leader.viewPerson", { name: author.name })} aria-expanded={open}>
          <span className={styles.authorAvatar} data-avatar={avatarTone(author.name)}>{faceInitials(author.name)}</span>
          <span className={styles.authorText}>
            <span className={styles.authorName}>{author.name}</span>
            <span className={styles.authorLine}>{t("leader.authorLine", { role: author.role, raised: idea.raised })}</span>
          </span>
        </button>
        {open && <div className={styles.pop}><PersonCard p={author} /></div>}
      </div>
      <span className={styles.badge} data-tone={idea.tone}>{idea.badge}</span>
      <button type="button" className={styles.close} onClick={onClose} title={t("leader.backToInbox")} aria-label={t("leader.backToInbox")}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}
