"use client";
import type { AffectedPerson } from "@/features/ideas/brief";
import styles from "./IdeaDetail.module.css";
import { avatarTone } from "@/lib/avatar";
import { useT } from "@/i18n/client";
import { faceInitials } from "@/lib/utils/format";
import { Sparkle } from "./ideaIcons";
import { PersonCard } from "./PersonCard";

export function PersonChip({ p, on, author, onToggle }: { p: AffectedPerson; on: boolean; author: string; onToggle: () => void }) {
  const t = useT();
  return (
    <span className={styles.chipWrap} data-aff="1">
      <button type="button" className={styles.personChip} data-on={on ? "true" : undefined} onClick={onToggle} title={p.ai ? t("leader.addedByAi") : t("leader.addedBy", { name: author })} aria-expanded={on}>
        <span className={styles.chipAvatar} data-avatar={avatarTone(p.name)}>{faceInitials(p.name)}</span>{p.name}{p.ai && <Sparkle />}
      </button>
      {on && <div className={styles.pop}><PersonCard p={p} why={p.why} /></div>}
    </span>
  );
}
