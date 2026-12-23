"use client";
// A new step typed into a board column (Board).
import { useState } from "react";
import { useAct, useWorkspace } from "@/components/workspace/contexts";
import type { Step, StepColumn } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { useSend, type withIds } from "../../parts";
import type { ToolProps } from "../../tools/types";
import styles from "./Board.module.css";

export function Composer({ p, column, team, ownerUserId, onCancel, onBlocked }: {
  p: ToolProps["p"]; column: StepColumn; team: ReturnType<typeof withIds>; ownerUserId: string | null;
  onCancel: () => void; onBlocked: (step: Step) => void;
}) {
  const { S } = useWorkspace();
  const act = useAct();
  const send = useSend(p);
  const t = useT();
  const [text, setText] = useState("");
  const [owner, setOwner] = useState(ownerUserId ?? "");
  const [due, setDue] = useState("");
  const submit = () => {
    if (!text.trim()) return;
    // Blocked creation starts in To do; the existing waiting-on form owns the blocked move.
    const to = column === "blocked" ? "todo" : column;
    const name = team.find((person) => person.userId === owner)?.name;
    const dueDay = due === "" ? undefined : S.day + Math.max(0, Math.round(Number(due)));
    send("project.step.added", { stepId: "probe", text: text.trim(), to }, () => {
      const id = act.project.addStep(p.id, text.trim(), name, dueDay, to, undefined, owner || null);
      if (column === "blocked") {
        onBlocked({
          id, text: text.trim(), owner: name ?? null, ownerUserId: owner || null, dueDay: dueDay ?? null, column: "todo",
          why: "", note: "", addedDay: S.day, movedDay: S.day, by: "", startedDay: null, doneDay: null,
          external: null, checklist: [], comments: [], waitingOn: null,
        });
      }
      setText(""); setDue("");
    });
  };
  const onEscape = (e: React.KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onCancel(); } };
  const onEnter = (e: React.KeyboardEvent) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } };
  return (
    <form className={styles.composer} onSubmit={(e) => { e.preventDefault(); submit(); }} onKeyDown={onEscape}>
      <textarea
        className="nh-input" autoFocus aria-label={t("projects.newStep")} placeholder={t("projectSteps.stepTitle")} maxLength={500} rows={2}
        value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onEnter}
      />
      <div className={styles.composerRow}>
        <select className="nh-input" aria-label={t("projectSteps.owner")} value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="">{t("projectSteps.noOwner")}</option>
          {team.map((person) => <option key={person.userId} value={person.userId}>{person.name}</option>)}
        </select>
        <input
          className="nh-input" type="number" min={0} max={365} aria-label={t("projects.dueInDays")} placeholder={t("projectSteps.due")}
          value={due} onChange={(e) => setDue(e.target.value)}
        />
      </div>
      <div className={styles.composerRow}>
        <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={!text.trim()}>{t("projectSteps.add")}</button>
        <button type="button" className={styles.quiet} onClick={onCancel}>{t("projectSteps.cancel")}</button>
      </div>
      <small>{t("projectSteps.enterAdd")}</small>
    </form>
  );
}
