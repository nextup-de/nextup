"use client";
// The facts of a step in its panel: status, owner, due day and who it waits on. Each is a control for whoever may change it.
import { useState } from "react";
import { useWorkspace } from "@/components/workspace/contexts";
import { statusOptions } from "@/features/projects/step-panel";
import type { ReducedProject, Step } from "@/features/projects/types";
import { columnLabel, type JiraRow } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { teamOf, withIds } from "../../parts";
import { panelPeople } from "./people";
import type { StepPanelState } from "./useStepPanel";
import styles from "./Panel.module.css";

type Props = { p: ReducedProject; step: Step; jira: JiraRow; panel: StepPanelState };

function StatusField({ p, step, jira, panel }: Props) {
  const t = useT();
  const locale = useLocale();
  const open = panel.openMenu === "status";
  const pick = (option: ReturnType<typeof statusOptions>[number]) => {
    panel.setOpenMenu(null);
    if (option.requiresReason) panel.setBlocking(true); else panel.move(option.column);
  };
  return (
    <div className={styles.field}>
      <span className={styles.label}>{t("projectSteps.status")}</span>
      <div className={styles.anchor} data-panel-menu="true">
        <button
          type="button" className={styles.status} disabled={!panel.canMove}
          aria-label={t("projectSteps.changeStatus")} aria-haspopup="menu" aria-expanded={open}
          onClick={() => panel.setOpenMenu(open ? null : "status")}
        >{columnLabel(step.column, locale)} ▾</button>
        {open && <div role="menu" aria-label={t("projectSteps.status")} className={styles.menu}>
          {statusOptions(p, step, jira).map((option) => (
            <button key={option.column} type="button" role="menuitemradio" aria-checked={option.current} disabled={option.current} onClick={() => pick(option)}>
              {columnLabel(option.column, locale)}{option.requiresReason ? "…" : ""}
            </button>
          ))}
          {jira.state === "synced" && <span className={styles.hint}>{t("projectSteps.jiraFollows")}</span>}
        </div>}
      </div>
    </div>
  );
}

function OwnerField({ p, step, panel }: Props) {
  const { seed } = useWorkspace();
  const t = useT();
  const team = withIds(teamOf(p, seed.seats));
  const id = `panel-owner-${step.id}`;
  const pick = (userId: string) => {
    const person = team.find((x) => x.userId === userId);
    panel.change({ owner: person?.name ?? "", ownerUserId: person?.userId ?? null });
  };
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>{t("projectSteps.owner")}</label>
      {panel.canEdit
        ? <select id={id} className="nh-input nh-select" value={step.ownerUserId ?? ""} onChange={(e) => pick(e.target.value)}>
            <option value="">{t("projectSteps.noOwner")}</option>
            {team.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
          </select>
        : <span>{step.owner || t("projectSteps.noOwner")}</span>}
    </div>
  );
}

/** Today, in a week, no day, or in so many working days (0 to 365). */
function DueControls({ step, panel }: Props) {
  const { S } = useWorkspace();
  const t = useT();
  const [inDays, setInDays] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const days = Number(inDays);
    const valid = inDays.trim() !== "" && Number.isInteger(days) && days >= 0 && days <= 365;
    if (valid && panel.change({ dueDay: S.day + days })) setInDays("");
  };
  return (
    <div className={styles.row}>
      <button type="button" className={styles.link} onClick={() => panel.change({ dueDay: S.day })}>{t("common.today")}</button>
      <button type="button" className={styles.link} onClick={() => panel.change({ dueDay: S.day + 7 })}>{t("projects.quickWeek1")}</button>
      {step.dueDay !== null && (
        <button type="button" className={styles.link} onClick={() => panel.change({ dueDay: null })}>{t("projectSteps.clearDue")}</button>
      )}
      <form onSubmit={submit}>
        <input
          className="nh-input" type="number" min={0} max={365} value={inDays} onChange={(e) => setInDays(e.target.value)}
          placeholder={t("projects.daysPlaceholder")} aria-label={t("projects.dueInHowMany")}
        />
      </form>
    </div>
  );
}

/** The person as the org chart names them now, else the name written with the step. */
function useWaitingName({ waitingOn }: Step): string | null | undefined {
  const people = panelPeople(useWorkspace());
  if (waitingOn?.kind !== "person") return waitingOn?.name;
  return people.find((x) => x.userId === waitingOn.userId)?.name ?? waitingOn.name;
}

export function PanelFields(props: Props) {
  const { step, panel } = props;
  const { f } = useWorkspace();
  const t = useT();
  const waitingName = useWaitingName(step);
  return (
    <div className={styles.fields}>
      <StatusField {...props} />
      <OwnerField {...props} />
      <div className={styles.field}>
        <span className={styles.label}>{t("projectSteps.due")}</span>
        <div className={styles.section}>
          <span>{step.dueDay === null ? t("projectSteps.noDueDate") : f(step.dueDay)}</span>
          {panel.canEdit && <DueControls {...props} />}
        </div>
      </div>
      {waitingName && <div className={styles.field}><span className={styles.label}>{t("projectSteps.waitingOn")}</span><span>{waitingName}</span></div>}
    </div>
  );
}
