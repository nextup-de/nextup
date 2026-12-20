"use client";
import type { AffectedDept } from "@/features/ideas/brief";
import styles from "./IdeaDetail.module.css";
import { avatarTone } from "@/lib/avatar";
import { deptTone } from "@/lib/dept-tone";
import { useT } from "@/i18n/client";
import { faceInitials } from "@/lib/utils/format";
import { Chevron, Sparkle } from "./ideaIcons";
import { PersonCard } from "./PersonCard";

export function DeptChip({ d, on, member, author, onToggle, onMember }: { d: AffectedDept; on: boolean; member: string | null; author: string; onToggle: () => void; onMember: (n: string | null) => void }) {
  const t = useT();
  const m = member ? d.members.find((x) => x.name === member) ?? null : null;
  return (
    <span className={styles.chipWrap} data-aff="1">
      <button type="button" className={styles.deptChip} data-dept-tone={deptTone(d.name)} data-on={on ? "true" : undefined} onClick={onToggle} title={d.ai ? t("leader.addedByAi") : t("leader.addedBy", { name: author })} aria-expanded={on}>
        {d.name}{d.ai && <Sparkle />}
      </button>
      {on && (
        <div className={`${styles.pop} ${styles.popList}`}>
          {!m ? (
            <>
              <div className={styles.popListHead}><span className={styles.popName}>{d.name}</span><span className={styles.small}>{t("leader.persons", { count: d.members.length })}</span></div>
              {d.why && <div className={styles.aiWhy}><Sparkle /><span>{d.why}</span></div>}
              <div className={styles.members}>
                {d.members.map((x) => (
                  <button key={x.name} type="button" className={styles.member} onClick={() => onMember(x.name)}>
                    <span className={styles.memberAvatar} data-avatar={avatarTone(x.name)}>{faceInitials(x.name)}</span>
                    <span className={styles.popWho}><span className={styles.memberName}>{x.name}</span><span className={styles.popRole}>{x.role}</span></span>
                    <span className={styles.memberGo}><Chevron /></span>
                  </button>
                ))}
                {d.members.length === 0 && <span className={styles.small}>{t("leader.nobodyOnChart")}</span>}
              </div>
            </>
          ) : (
            <div className={styles.drill}>
              <button type="button" className={styles.back} onClick={() => onMember(null)}><Chevron back />{d.name}</button>
              <PersonCard p={m} />
            </div>
          )}
        </div>
      )}
    </span>
  );
}
