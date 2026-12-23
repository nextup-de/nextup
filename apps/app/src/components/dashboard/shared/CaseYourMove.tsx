"use client";
// The right-hand card of a case's page: its score, the corrections, who else it hits and why, the comments and
// the box to add one (or, once it is a project, the link there).
import Link from "next/link";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { PersonFace, SectionCard } from "@/components/ui/elements";
import type { ReducedCase } from "@/features/cases/reducer";
import type { affectedOn, commentsOn, rescoresOn } from "@/features/cases/selectors";
import type { ReducedProject } from "@/features/projects/types";
import { projectLabel } from "@/features/projects/selectors";
import { scoreBand, type scoreCase } from "@/features/scoring";
import { useT } from "@/i18n/client";
import styles from "./CaseDetailView.module.css";

export function CaseYourMove({ c, embedded, mine, score, updates, standing, reasons, comments, project, hiddenDraft, note, setNote, sendNote }: {
  c: ReducedCase; embedded: boolean; mine: boolean; score: ReturnType<typeof scoreCase>; updates: ReturnType<typeof rescoresOn>; standing: string[];
  reasons: ReturnType<typeof affectedOn>; comments: ReturnType<typeof commentsOn>; project: ReducedProject | undefined; hiddenDraft: boolean;
  note: string; setNote: (s: string) => void; sendNote: () => void;
}) {
  const { href, f } = useWorkspace();
  const { me } = useViewer();
  const t = useT();
  const isMe = (userId: string | null | undefined) => me.userId !== null && userId === me.userId;
  return (
    <SectionCard title={embedded ? undefined : t("dashboard.detailYourMove")} name="your-move">
      {!embedded && <div className={styles.score} title={score.parts.map((p) => "+" + p.points + " " + p.label).join("\n") || t("dashboard.detailBaseOnly")}>
        <span className={styles.scoreV} data-band={scoreBand(score.value)}>{score.value}</span>
        <span className={styles.scoreL}>{t("dashboard.detailScore", { parts: score.parts.length ? score.parts.map((p) => p.label.toLowerCase()).join(", ") : t("dashboard.detailBaseOnlyLc") })}</span>
      </div>}
      {updates.map((u) => (
        <div key={u.id} className={styles.corr}>{t("dashboard.detailCorrected", { text: u.text, by: isMe(u.byUserId) ? t("dashboard.detailYou") : u.by, date: f(u.day) })}</div>
      ))}
      {standing.length > 0 && (
        <div className={styles.standing}>
          <span className={styles.avatars}>{standing.slice(0, 6).map((n) => <PersonFace key={n} name={n} size="sm" />)}</span>
          <span className={styles.small}>{t("dashboard.detailAffected", { count: standing.length, name: standing[0], by: mine ? t("dashboard.detailByYou") : c.from })}</span>
        </div>
      )}
      {reasons.map((a) => (
        <div key={a.name} className={styles.corr}>{t("dashboard.detailAsLead", { who: isMe(a.userId) ? t("dashboard.detailYouCap") : a.name, why: a.why ?? "", date: f(a.day) })}</div>
      ))}
      <div className={styles.thread}>
        {!embedded && comments.map((m) => (
          <div key={m.id} className={styles.comment}>
            <PersonFace name={m.by} size="sm" />
            <div className={styles.commentBody}>
              <div className={styles.commentText}>{m.text}</div>
              <div className={styles.commentBy}>{isMe(m.byUserId) ? t("dashboard.detailYou") : m.by} · {f(m.day)}{m.rescore && <span className={styles.rescoreTag}>{t("dashboard.detailNewInfoTag")}</span>}</div>
            </div>
          </div>
        ))}
        {project && !embedded ? (
          <div className={styles.moved}>{t("dashboard.detailArchivedMoved")} <Link href={href("/projects/" + project.id)}>{projectLabel(project)} {project.title} →</Link></div>
        ) : hiddenDraft || embedded ? null : (
        <div className={styles.noteRow}>
          <input className={styles.note} value={note} onChange={(e) => setNote(e.target.value)} placeholder={comments.length ? t("dashboard.detailAddThread") : t("dashboard.detailAddKnow")} aria-label={t("dashboard.detailComment")}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); sendNote(); } }} />
          <button type="button" className={styles.soft} onClick={sendNote} disabled={!note.trim()}>{t("dashboard.detailPost")}</button>
        </div>
        )}
      </div>
    </SectionCard>
  );
}
