"use client";
// Who stands behind a case, under the idea's card: the corrections of its score, who else it hits, and why a lead says so.
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { PersonFace, SectionCard } from "@/components/ui/elements";
import type { ReducedCase } from "@/features/cases/reducer";
import type { affectedOn, rescoresOn } from "@/features/cases/selectors";
import { useT } from "@/i18n/client";
import styles from "./CaseDetailView.module.css";

export function CaseStanding({ c, mine, updates, standing, reasons }: {
  c: ReducedCase; mine: boolean; updates: ReturnType<typeof rescoresOn>; standing: string[]; reasons: ReturnType<typeof affectedOn>;
}) {
  const { f } = useWorkspace();
  const { me } = useViewer();
  const t = useT();
  const isMe = (userId: string | null | undefined) => me.userId !== null && userId === me.userId;
  return (
    <SectionCard name="standing">
      {updates.map((u) => (
        <div key={u.id} className={styles.corr}>
          {t("dashboard.detailCorrected", { text: u.text, by: isMe(u.byUserId) ? t("dashboard.detailYou") : u.by, date: f(u.day) })}
        </div>
      ))}
      {standing.length > 0 && (
        <div className={styles.standing}>
          <span className={styles.avatars}>{standing.slice(0, 6).map((n) => <PersonFace key={n} name={n} size="sm" />)}</span>
          <span className={styles.small}>
            {t("dashboard.detailAffected", { count: standing.length, name: standing[0], by: mine ? t("dashboard.detailByYou") : c.from })}
          </span>
        </div>
      )}
      {reasons.map((a) => (
        <div key={a.name} className={styles.corr}>
          {t("dashboard.detailAsLead", { who: isMe(a.userId) ? t("dashboard.detailYouCap") : a.name, why: a.why ?? "", date: f(a.day) })}
        </div>
      ))}
    </SectionCard>
  );
}
