"use client";
// One card of the board, opened: what it is, who owns it, when it is due, the details, the tool it
// lives in, everything that happened to it, and the moves - the way to move a card without dragging
// (keyboard, phone). Each change is one project.step.* event; text and details save together.
import type { ReducedProject, Step } from "@/features/projects/types";
import { columnLabel, toolName, type JiraRow } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { StepFields } from "./StepFields";
import { StepMore } from "./StepMore";
import { StepMoveField } from "./StepMoveField";
import { useStepDetail } from "./useStepDetail";
import styles from "./Projects.module.css";

export function StepDetail({ p, s, jira, onClose }: { p: ReducedProject; s: Step; jira: JiraRow; onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  const sd = useStepDetail(p, s, onClose);
  const { r, edit, text, setText, removing, setRemoving, panel, change, tool, href } = sd;

  return (
    <div className={styles.sheetWrap}>
      <button type="button" className={styles.scrim} onClick={onClose} aria-label={t("projects.closeStep")} tabIndex={-1} />
      <div ref={panel} className={styles.sheet} role="dialog" aria-modal="true" aria-label={s.text} tabIndex={-1}>
        <div className={styles.sheetHead}>
          <span className={styles.colPill} data-col={s.column}>{columnLabel(s.column, locale)}</span>
          {tool && s.external && (href
            ? <a href={href} target="_blank" rel="noreferrer noopener" className={styles.key}>{toolName(tool, locale)} · {s.external.key}</a>
            : <span className={styles.key}>{toolName(tool, locale)} · {s.external.key}</span>)}
          <button type="button" className={styles.sheetClose} onClick={onClose} aria-label={t("common.close")}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        <div className={styles.sheetBody}>
          {edit
            ? <textarea id={"step-title-" + s.id} className={`nh-input ${styles.sheetTitleInput}`} value={text} onChange={(e) => setText(e.target.value)} aria-label={t("projects.step")} maxLength={500} rows={2} />
            : <h2 id={"step-title-" + s.id} className={styles.sheetTitle}>{s.text}</h2>}

          {r.moveStep(s) && <StepMoveField s={s} sd={sd} />}
          {s.column === "blocked" && s.why && <div className={styles.blockedWhy}>{t("projects.blockedWhy", { why: s.why })}</div>}

          <StepFields s={s} sd={sd} />

          {/* The ticket link, the step's facts and its history open on demand (DESIGN_RULES §9). */}
          <StepMore p={p} s={s} jira={jira} sd={sd} />

          {r.removeStep(s) && (
            <div className={styles.sheetFoot}>
              {!removing
                ? <button type="button" className={styles.quiet} onClick={() => setRemoving(true)}>{t("projects.removeStep")}</button>
                : (
                  <span className={styles.actionRow}>
                    <span className={styles.muted}>{t("projects.removeAsk")}</span>
                    <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={() => { if (change({ removed: true })) onClose(); }}>{t("projects.removeYes")}</button>
                    <button type="button" className={styles.quiet} onClick={() => setRemoving(false)}>{t("projects.keepIt")}</button>
                  </span>
                )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
