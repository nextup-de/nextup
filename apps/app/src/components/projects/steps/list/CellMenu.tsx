"use client";
import { useEffect, useRef, useState } from "react";
import { useAct, useWorkspace } from "@/components/workspace/contexts";
import { cellEdit } from "@/features/projects/list-view";
import { statusOptions } from "@/features/projects/step-panel";
import type { ReducedProject, Step } from "@/features/projects/types";
import { columnLabel, type JiraRow } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import type { Person } from "@/components/workspace/viewer";
import { useSend } from "../../parts";
import { MarkBlockedForm } from "../MarkBlockedForm";
import { listDueDate, listDueOffset } from "./dates";
import styles from "./List.module.css";

const MENU_LABEL = { status: "projectSteps.changeStatus", owner: "projectSteps.changeOwner", due: "projectSteps.changeDue" } as const;
/** Working days from today, and the button's name. */
const QUICK_DUE = [
  [0, "common.today"], [3, "projectSteps.listThreeDays"], [5, "projectSteps.listWeek"], [10, "projectSteps.listTwoWeeks"],
] as const;

export function CellMenu({ p, step, column, jira, team, onClose }: {
  p: ReducedProject; step: Step; column: "status" | "owner" | "due"; jira: JiraRow; team: Person[]; onClose: () => void;
}) {
  const { S, seed } = useWorkspace();
  const act = useAct();
  const send = useSend(p);
  const t = useT();
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [date, setDate] = useState("");
  const [badDate, setBadDate] = useState(false);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("input, button:not(:disabled), textarea")?.focus();
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [onClose]);
  const edit = (event: ReturnType<typeof cellEdit>) => {
    const change = { ...event.payload };
    delete change.stepId;
    if (send(event.type, event.payload, () => act.project.editStep(p.id, step.id, change))) onClose();
  };
  const setDue = (day: number | null) => edit(cellEdit(step, "due", day));
  const chooseDate = () => {
    if (!date) return;
    const day = listDueDate(date, seed.clock, new Date());
    if (day === null) { setBadDate(true); return; }
    setDue(day);
  };
  const byName = (person: Person) => person.name.toLocaleLowerCase(locale).includes(query.toLocaleLowerCase(locale));
  const chooseStatus = (option: ReturnType<typeof statusOptions>[number]) => {
    if (option.requiresReason) { setBlocked(true); return; }
    const event = cellEdit(step, "status", option.column);
    if (send(event.type, event.payload, () => act.project.moveStep(p.id, step.id, option.column))) onClose();
  };
  // Keys stay in the menu: the row and the page under it also answer to Enter and Escape.
  const onKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };
  return (
    <div ref={ref} className={styles.menu} role="dialog" aria-label={t(MENU_LABEL[column])} onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
      {column === "status" && (blocked ? <MarkBlockedForm p={p} step={step} onCancel={onClose} onDone={onClose} /> : <>
        <div role="menu" aria-label={t("projectSteps.status")}>
          {statusOptions(p, step, jira).map((option) => (
            <button
              key={option.column} type="button" role="menuitemradio" aria-checked={option.current} disabled={option.current}
              onClick={() => chooseStatus(option)}
            >{columnLabel(option.column, locale)}{option.requiresReason ? "…" : ""}</button>
          ))}
        </div>
        {jira.state === "synced" && <small>{t("projectSteps.jiraFollows")}</small>}
      </>)}
      {column === "owner" && <>
        <input
          className="nh-input" type="search" aria-label={t("projectSteps.listSearchPeople")} placeholder={t("projectSteps.listSearchPeople")}
          value={query} onChange={(e) => setQuery(e.target.value)}
        />
        {team.filter(byName).map((person) => (
          <button
            key={person.userId} type="button" aria-pressed={step.ownerUserId === person.userId}
            onClick={() => edit(cellEdit(step, "owner", person))}
          >{person.name}</button>
        ))}
        <button type="button" onClick={() => edit(cellEdit(step, "owner", null))}>{t("projectSteps.noOwner")}</button>
      </>}
      {column === "due" && <>
        {QUICK_DUE.map(([days, label]) => (
          <button type="button" key={days} onClick={() => setDue(S.day + listDueOffset(seed.clock, days))}>{t(label)}</button>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); chooseDate(); }}>
          <label>
            {t("projectSteps.listDate")}
            <input className="nh-input" type="date" required value={date} onChange={(e) => { setDate(e.target.value); setBadDate(false); }} />
          </label>
          {badDate && <p role="alert">{t("projectSteps.listBadDate")}</p>}
          <button type="submit">{t("projectSteps.save")}</button>
        </form>
        <button type="button" onClick={() => setDue(null)}>{t("projectSteps.clearDue")}</button>
      </>}
    </div>
  );
}
