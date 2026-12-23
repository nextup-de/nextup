"use client";
// An opened step's own fields: its owner and due day, its details, and Save or Undo for what was written.
import { useWorkspace } from "@/components/workspace/contexts";
import { PersonFace } from "@/components/ui/elements";
import type { Step } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import type { StepDetailState } from "./useStepDetail";
import styles from "./Projects.module.css";

const DUE_QUICK = [
  { key: "common.today", days: 0 }, { key: "projects.quickDays3", days: 3 }, { key: "projects.quickWeek1", days: 7 }, { key: "projects.quickWeeks2", days: 14 },
] as const;

export function StepFields({ s, sd }: { s: Step; sd: StepDetailState }) {
  const { S, f } = useWorkspace();
  const t = useT();
  const { team, edit, text, setText, note, setNote, inDays, setInDays, meOnTeam, dirty, change, save, late } = sd;
  return (
    <>
      <div className={styles.sheetGrid}>
        <div className={styles.sheetField}>
          <span className={styles.fieldLabel}>{t("projects.owner")}</span>
          {edit ? (
            <span className={styles.actionRow}>
              <select className={`nh-input nh-select ${styles.input}`} value={s.ownerUserId ?? ""} onChange={(e) => { const m = team.find((x) => x.userId === e.target.value); change({ owner: m?.name ?? "", ownerUserId: m?.userId ?? null }); }} aria-label={t("projects.owner")}>
                <option value="">{t("projects.noOwner")}</option>
                {team.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
              </select>
              {meOnTeam && s.ownerUserId !== meOnTeam.userId && <button type="button" className={styles.quietLink} onClick={() => change({ owner: meOnTeam.name, ownerUserId: meOnTeam.userId })}>{t("projects.takeIt")}</button>}
            </span>
          ) : (
            <span className={styles.owner}>{s.owner ? <><PersonFace name={s.owner} size="sm" />{s.owner}</> : t("projects.noOwner")}</span>
          )}
        </div>
        {(s.dueDay !== null || edit) && <div className={styles.sheetField}>
          <span className={styles.fieldLabel}>{t("projects.due")}</span>
          {s.dueDay !== null && <span className={styles.dueNow} data-late={late ? "true" : undefined}>
            {late ? t("projects.lateSince", { day: f(s.dueDay) }) : f(s.dueDay)}
          </span>}
          {edit && (
            <span className={styles.chipRow}>
              {DUE_QUICK.map((q) => (
                <button key={q.days} type="button" className={styles.chipBtn} onClick={() => change({ dueDay: S.day + q.days })}>{t(q.key)}</button>
              ))}
              <form className={styles.inlineDays} onSubmit={(e) => { e.preventDefault(); const n = Math.round(Number(inDays)); if (inDays.trim() && Number.isFinite(n) && n >= 0) { change({ dueDay: S.day + n }); setInDays(""); } }}>
                <input className={`nh-input ${styles.input} ${styles.tinyInput}`} type="number" min={0} max={365} value={inDays} onChange={(e) => setInDays(e.target.value)} placeholder={t("projects.daysPlaceholder")} aria-label={t("projects.dueInHowMany")} />
              </form>
              {s.dueDay !== null && <button type="button" className={styles.chipBtn} onClick={() => change({ dueDay: null })}>{t("projects.none")}</button>}
            </span>
          )}
        </div>}
      </div>

      {(edit || s.note) && <div className={styles.sheetField}>
        <label className={styles.fieldLabel} htmlFor={"step-note-" + s.id}>{t("projects.details")}</label>
        {edit
          ? <textarea id={"step-note-" + s.id} className={`nh-input nh-textarea ${styles.textarea}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("projects.detailsPlaceholder")} maxLength={2000} />
          : <p className={styles.originBody}>{s.note}</p>}
      </div>}
      {edit && (
        <span className={styles.actionRow}>
          <button type="button" className="nh-btn nh-btn-primary nh-btn-sm" disabled={!dirty || !text.trim()} onClick={save}>{t("projects.saveChanges")}</button>
          {dirty && <button type="button" className={styles.quiet} onClick={() => { setText(s.text); setNote(s.note); }}>{t("projects.undo")}</button>}
        </span>
      )}
    </>
  );
}
