"use client";
// Create milestone: name, start, ship date and a description (Milestones).
import { useState } from "react";
import { MILESTONE_KEYS, validMilestone, type MilestoneIssue, type MilestonesKey } from "@/features/projects/milestones-view";
import { useT } from "@/i18n/client";
import { useDayMap } from "../calendar/days";
import styles from "./Milestones.module.css";
import { DialogPanel } from "@/components/ui/DialogPanel";

export function CreateDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (input: { title: string; startDay?: number | null; dueDay: number; note?: string }) => unknown }) {
  const t = useT();
  const tx = (key: MilestonesKey, params?: Record<string, string | number>) => t(MILESTONE_KEYS[key], params);
  const map = useDayMap();
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [due, setDue] = useState("");
  const [note, setNote] = useState("");
  const [issue, setIssue] = useState<MilestoneIssue | "badDay" | null>(null);
  const submit = () => {
    const dueDay = due ? map.dayOf(due) : null;
    const startDay = start ? map.dayOf(start) : null;
    if ((due && dueDay === null) || (start && startDay === null)) { setIssue("badDay"); return; }
    const input = { title: title.trim(), ...(start ? { startDay } : {}), dueDay: dueDay as number, ...(note.trim() ? { note: note.trim() } : {}) };
    const problem = validMilestone({ ...input, dueDay: dueDay ?? undefined });
    if (problem) { setIssue(problem); return; }
    if (onCreate(input)) onClose();
  };
  return <div className={styles.scrim}>
    <DialogPanel as="form" className={styles.dialog} onEscape={onClose} aria-label={tx("dialogTitle")} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className={styles.dialogHead}><h2>{tx("dialogTitle")}</h2><button type="button" className={styles.more} aria-label={tx("cancel")} onClick={onClose}>×</button></div>
      <label>{tx("name")}<input className="nh-input" autoFocus maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className={styles.dates}>
        <label>{tx("starts")}<input className="nh-input" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
        <label>{tx("ships")}<input className="nh-input" type="date" required value={due} onChange={(e) => setDue(e.target.value)} /></label>
      </div>
      <label>{tx("description")}<textarea className="nh-input" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {issue && <p role="alert" className={styles.error}>{issue === "title" ? tx("issueTitle") : issue === "note" ? tx("issueNote") : issue === "due" ? tx("issueDue") : issue === "dates" ? tx("issueDates") : tx("badDay")}</p>}
      <div className={styles.actions}>
        <button type="button" className="nh-btn" onClick={onClose}>{tx("cancel")}</button>
        <button type="submit" className="nh-btn nh-btn-primary" disabled={!title.trim()}>{tx("create")}</button>
      </div>
    </DialogPanel>
  </div>;
}
