"use client";
// One card on the board: its ticket key and age, the text that opens it, the touch grip, its role, owner and due
// day; and, after a drop on Blocked, the box that asks what blocks it.
import { useState } from "react";
import { useAct, useWorkspace } from "@/components/workspace/contexts";
import { PersonFace } from "@/components/ui/elements";
import type { ReducedProject, Step } from "@/features/projects/types";
import { columnLabel, safeUrl, toolName, toolOf } from "@/features/projects/views";
import { useFormat, useLocale, useT } from "@/i18n/client";
import { useRights, useSend } from "./parts";
import type { Grip, Spot } from "./useBoardDrag";
import styles from "./Projects.module.css";
import roleStyles from "./ProjectBoard.module.css";
import { stepRoleLabel } from "@/features/projects/step-role";

type CardProps = {
  p: ReducedProject; s: Step; dragging: boolean; mine: boolean;
  onDragStart: () => void; onDragEnd: () => void; onDragOver: (e: React.DragEvent) => void; onOpen: () => void;
  grip: Grip;
  ask: Spot | null; onAsked: () => void;
  /** The project is synced to Jira and this card has no issue yet. */
  waiting: boolean;
};

export function StepCard({ p, s, dragging, mine, onDragStart, onDragEnd, onDragOver, onOpen, ask, onAsked, grip, waiting }: CardProps) {
  const { S, f } = useWorkspace();
  const act = useAct();
  const t = useT();
  const locale = useLocale();
  const fmt = useFormat();
  const r = useRights(p);
  const send = useSend(p);
  const [why, setWhy] = useState("");
  const canDrag = r.moveStep(s) && !ask;
  const late = s.dueDay !== null && s.column !== "done" && S.day > s.dueDay;
  const soon = !late && s.dueDay !== null && s.column !== "done" && s.dueDay - S.day <= 2;
  const age = S.day - s.movedDay;
  const tool = s.external ? toolOf(s.external.system) : null;
  const href = safeUrl(s.external?.url);
  const close = () => { setWhy(""); onAsked(); };
  const roleKey = stepRoleLabel(s);

  return (
    <article
      className={styles.step} aria-label={s.text} draggable={canDrag} data-step={s.id} data-col={s.column} data-dropped={s.dropped ? "true" : undefined}
      title={s.dropped ? t("projectResult.dropped", { why: s.dropped.why }) : undefined}
      data-dragging={dragging ? "true" : undefined} data-mine={mine ? "true" : undefined} data-late={late ? "true" : undefined}
      onDragStart={(e) => { if (!canDrag) return; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", s.id); onDragStart(); }}
      onDragEnd={onDragEnd} onDragOver={onDragOver}
    >
      {(tool || age > 0 || waiting) && (
        <div className={styles.stepTop}>
          {waiting && !s.external && <span className={styles.waitKey} title={t("projects.waitKeyTitle")}>{t("projects.waitKey")}</span>}
          {tool && s.external && (href
            ? <a href={href} target="_blank" rel="noreferrer noopener" className={styles.key} title={t("projects.openIn", { tool: toolName(tool, locale) })}>{s.external.key}</a>
            : <span className={styles.key} title={toolName(tool, locale)}>{s.external.key}</span>)}
          {s.column !== "done" && age > 0 && <span className={styles.age} title={t("projects.ageTitle", { column: columnLabel(s.column, locale), days: fmt.days(age) })}>{age}{t("projects.unitDays")}</span>}
        </div>
      )}
      <div className={styles.stepRow}>
        <button type="button" className={styles.stepOpen} onClick={onOpen} aria-label={t("projects.openStep", { text: s.text })}>{s.text}</button>
        {/* Touch screens only (CSS): hold and drag. The keyboard moves a card from its sheet. */}
        {canDrag && (
          <span
            className={styles.dragGrip} role="button" tabIndex={-1} aria-label={t("projects.dragStep", { text: s.text })}
            // No mousedown default: the card is draggable the HTML5 way too, and that drag would cancel this one.
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={(e) => grip.down(e, s)} onPointerMove={grip.move} onPointerUp={grip.up} onPointerCancel={grip.cancel}
          >
            <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true"><circle cx="3" cy="3" r="1.5" /><circle cx="9" cy="3" r="1.5" /><circle cx="3" cy="8" r="1.5" /><circle cx="9" cy="8" r="1.5" /><circle cx="3" cy="13" r="1.5" /><circle cx="9" cy="13" r="1.5" /></svg>
          </span>
        )}
      </div>
      {roleKey && <span className={roleStyles.roleLabel}>{t(roleKey)}</span>}
      {s.column === "blocked" && s.why && <div className={styles.blockedWhy}>{s.why}</div>}
      <div className={styles.stepFoot}>
        {s.owner ? <span className={styles.owner}><PersonFace name={s.owner} size="sm" /><span>{s.owner}</span></span> : <span className={styles.noOwner}>{t("projects.noOwner")}</span>}
        <span className={styles.stepIcons}>
          {s.note && <span className={styles.noteMark} title={t("projects.hasDetails")} aria-label={t("projects.hasDetails")}>≡</span>}
          {s.dueDay !== null && (s.column === "done"
            ? <span className={styles.dueChip}>{s.doneDay !== null ? t("projects.doneOn", { day: f(s.doneDay) }) : t("projects.dueLower", { day: f(s.dueDay) })}</span>
            : <span className={styles.dueChip} data-late={late ? "true" : undefined} data-soon={soon ? "true" : undefined}>{late ? t("projects.lateShort") + " · " : ""}{f(s.dueDay)}</span>)}
        </span>
      </div>
      {ask && (
        <form className={styles.whyForm} onSubmit={(e) => { e.preventDefault(); if (why.trim() && send("project.step.moved", { stepId: s.id, to: "blocked", why: why.trim(), before: ask.before }, () => act.project.moveStep(p.id, s.id, "blocked", why.trim(), ask.before))) close(); }}>
          <input className={`nh-input ${styles.input}`} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t("projects.whatBlocks")} aria-label={t("projects.whatBlocks")} autoFocus />
          <span className={styles.actionRow}>
            <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={!why.trim()}>{t("projects.markBlocked")}</button>
            <button type="button" className={styles.quiet} onClick={close}>{t("common.cancel")}</button>
          </span>
        </form>
      )}
    </article>
  );
}
