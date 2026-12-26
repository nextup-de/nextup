"use client";
import { useState } from "react";
import { useAct, useWorkspace } from "@/components/workspace/contexts";
import type { ReducedProject, StepColumn } from "@/features/projects/types";
import { columnLabel } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import type { Person } from "@/components/workspace/viewer";
import { useSend } from "./parts";
import styles from "./Projects.module.css";

/** A new step at the foot of a column: Enter adds it and keeps the box open for the next one. */
export function StepComposer({ p, col, team, focus, onClose }: { p: ReducedProject; col: StepColumn; team: Person[]; focus: boolean; onClose: () => void }) {
  const { S } = useWorkspace();
  const act = useAct();
  const t = useT();
  const locale = useLocale();
  const send = useSend(p);
  const [text, setText] = useState("");
  const [owner, setOwner] = useState("");
  const [inDays, setInDays] = useState("");
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    const n = inDays.trim() === "" ? NaN : Math.max(0, Math.round(Number(inDays)));
    const due = Number.isNaN(n) ? undefined : S.day + n;
    const to = col === "todo" ? undefined : col;
    if (send("project.step.added", { stepId: "probe", text: t, to }, () => act.project.addStep(p.id, t, team.find((m) => m.userId === owner)?.name, due, to, undefined, owner || null))) { setText(""); setInDays(""); }
  };

  return (
    <form className={styles.composer} aria-label={t("projects.newStepIn", { column: columnLabel(col, locale) })} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <textarea
        className={`nh-input ${styles.composerText}`} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("projects.newStepPlaceholder")} aria-label={t("projects.newStep")} maxLength={500} rows={2}
        autoFocus={focus}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
          if (e.key === "Escape") onClose();
        }}
      />
      <div className={styles.composerRow}>
        <select className={`nh-input nh-select ${styles.input} ${styles.grow}`} value={owner} onChange={(e) => setOwner(e.target.value)} aria-label={t("projects.owner")}>
          <option value="">{t("projects.noOwnerYet")}</option>
          {team.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
        </select>
        <input className={`nh-input ${styles.input} ${styles.days}`} type="number" min={0} max={365} value={inDays} onChange={(e) => setInDays(e.target.value)} placeholder={t("projects.dueInDays")} aria-label={t("projects.dueInDays")} />
      </div>
      <div className={styles.composerRow}>
        <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={!text.trim()}>{t("projects.addStepBtn")}</button>
        <button type="button" className={styles.quiet} onClick={onClose}>{t("common.close")}</button>
      </div>
    </form>
  );
}
