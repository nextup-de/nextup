"use client";
// The Calendar tool: the project's steps on the days they are due. A day is in DayCell, the steps without a day in
// UnscheduledDrawer, dragging and the date menu in useSchedule.
import { useState, type ComponentProps } from "react";
import { useAct, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { newId } from "@/features/cases/events";
import { calendarWeeks, quickAdd, unscheduled, type CalendarScale } from "@/features/projects/calendar-view";
import type { StepColumn } from "@/features/projects/types";
import { INTL_LOCALE } from "@/i18n";
import { useLocale, useT } from "@/i18n/client";
import { formatDate } from "@/i18n/format";
import { teamOf, useRights, useSend, withIds } from "../../parts";
import { CreateStepDialog } from "../../steps/CreateStepDialog";
import { StepPanel } from "../../steps/StepPanel";
import { HeadSlot } from "../../tools/HeadSlot";
import type { ToolProps } from "../../tools/types";
import { CalendarToolbar } from "./CalendarToolbar";
import { DayCell } from "./DayCell";
import { useDayMap } from "./days";
import { QuickAdd, type Cx } from "./QuickAdd";
import { UnscheduledDrawer } from "./UnscheduledDrawer";
import { useSchedule } from "./useSchedule";
import styles from "./Calendar.module.css";

type QuickStep = Parameters<ComponentProps<typeof QuickAdd>["onAdd"]>[0];

export function Calendar({ p, jira, page, tool }: ToolProps) {
  const { S, seed } = useWorkspace();
  const { actorUserId } = useViewer();
  const act = useAct();
  const t = useT();
  const locale = useLocale();
  const rights = useRights(p);
  const send = useSend(p);
  const map = useDayMap();
  const c: Cx = (key, params) => t(`projectCalendar.${key}`, params);
  const [anchor, setAnchor] = useState(map.today);
  const [scale, setScale] = useState<CalendarScale>("month");
  const [drawer, setDrawer] = useState(false);
  /** The date whose quick add is open. */
  const [quick, setQuick] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  /** What the quick add hands on to the full dialog. */
  const [preset, setPreset] = useState<{ dueDay: number; title: string; column: StepColumn } | null>(null);
  const schedule = useSchedule(p, { send, map, noWorkday: c("noWorkday") });

  const weeks = calendarWeeks(p, { month: anchor, scale, day: S.day, workdays: map.workdays, dateOf: map.dateOf, dayOf: map.dayOf });
  const loose = unscheduled(p);
  const dayName = (iso: string) => formatDate(locale, `${iso}T12:00:00Z`, "dayMonth");
  const weekday = new Intl.DateTimeFormat(INTL_LOCALE[locale], { weekday: "short", timeZone: "UTC" });
  const team = withIds(teamOf(p, seed.seats));
  const { over, dragged } = schedule;
  const hoveredDay = over && dragged && map.dayOf(over) !== null ? dayName(over) : null;

  const add = ({ day, title, column, owner }: QuickStep) => {
    const event = quickAdd(day, title, (prefix) => newId(prefix), { column, owner: owner?.name ?? null, ownerUserId: owner?.userId ?? null });
    if (!event) return;
    const step = event.payload;
    const added = send(event.type, step, () =>
      act.project.addStep(p.id, step.text, step.owner, step.dueDay, step.to, undefined, step.ownerUserId ?? null));
    if (added) setQuick(null);
  };

  return <section className={styles.calendar} aria-label={t("projectPlan.calendarLabel")}>
    <HeadSlot page={page} tool={tool}>
      <CalendarToolbar
        anchor={anchor} today={map.today} onAnchor={setAnchor} scale={scale} onScale={setScale}
        drawer={drawer} onDrawer={setDrawer} unscheduledCount={loose.length} c={c}
      />
    </HeadSlot>
    {schedule.error && <p role="alert" className={styles.error}>{schedule.error}</p>}
    <div className={styles.body}>
      <div className={styles.grid} data-days={map.workdays ? 5 : 7}>
        {weeks[0]?.map((cell) => {
          const name = weekday.format(new Date(`${cell.date}T12:00:00Z`));
          return <div key={name} className={styles.head}>{name}</div>;
        })}
        {weeks.flat().map((cell) => (
          <DayCell
            key={cell.date} p={p} cell={cell} dayName={dayName(cell.date)} canEdit={rights.addStep} schedule={schedule} c={c}
            onQuickAdd={() => { setQuick(cell.date); schedule.closeMenu(); }} onOpen={setOpen}
          >
            {quick === cell.date && cell.day !== null && <QuickAdd
              date={dayName(cell.date)} day={cell.day} team={team} me={actorUserId} c={c} onCancel={() => setQuick(null)} onAdd={add}
              onMore={({ day, title, column }) => { setPreset({ dueDay: day, title, column }); setQuick(null); }}
            />}
          </DayCell>
        ))}
      </div>
      {drawer && <UnscheduledDrawer
        steps={loose} today={map.today} canEdit={rights.addStep} schedule={schedule} c={c} hoveredDay={hoveredDay}
        onOpen={setOpen} onClose={() => setDrawer(false)}
      />}
    </div>
    {open && <StepPanel p={p} stepId={open} jira={jira} onClose={() => setOpen(null)} />}
    {preset && <CreateStepDialog p={p} open onClose={() => setPreset(null)} preset={preset} />}
  </section>;
}
