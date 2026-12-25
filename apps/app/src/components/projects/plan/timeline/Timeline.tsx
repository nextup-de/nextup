"use client";
// The Timeline tool: the project's steps as bars over the days. The names are in TimelineNames, the days and bars in
// TimelineGrid and TimelineBar, dragging in useBarDrag, sending and taking back in useDateEdits.
import { useRef, useState } from "react";
import { useWorkspace } from "@/components/workspace/contexts";
import { timelineRows, type TimelineGroupBy, type TimelineScale } from "@/features/projects/timeline-view";
import type { ProjectPage, ReducedProject, ToolInstance } from "@/features/projects/types";
import type { JiraRow } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { useIdInUrl, useUrlId } from "@/lib/use-url-id";
import { useRights } from "../../parts";
import { CreateStepDialog } from "../../steps/CreateStepDialog";
import { StepPanel } from "../../steps/StepPanel";
import { HeadSlot } from "../../tools/HeadSlot";
import { DatesForm } from "./DatesForm";
import { dayScale, timelineLines } from "./lines";
import { TimelineBar } from "./TimelineBar";
import { TimelineControls } from "./TimelineControls";
import { TimelineGrid } from "./TimelineGrid";
import { TimelineNames } from "./TimelineNames";
import { useBarDrag } from "./useBarDrag";
import { useDateEdits } from "./useDateEdits";
import styles from "./Timeline.module.css";

const COLUMN_PX = 160;

export function Timeline({ p, jira, page, tool }: { p: ReducedProject; jira: JiraRow; page: ProjectPage; tool: ToolInstance }) {
  const { S, f, seed } = useWorkspace();
  const t = useT();
  const rights = useRights(p);
  const [groupBy, setGroupBy] = useState<TimelineGroupBy>("milestone");
  const [scale, setScale] = useState<TimelineScale>("weeks");
  const [open, setOpen] = useState<string | null>(useUrlId("step"));
  useIdInUrl(open, setOpen, "step");
  const [datesFor, setDatesFor] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const { toast, apply } = useDateEdits(p);

  const view = timelineRows(p, { groupBy, scale, day: S.day, workdays: seed.clock.mode === "workdays" });
  const days = dayScale(view, COLUMN_PX);
  const lines = timelineLines(p, view);
  const drag = useBarDrag({ steps: p.steps, dayPx: days.dayPx, canEdit: rights.editStep, onChange: apply });
  const scrollToToday = () => scroller.current?.scrollTo({ left: Math.max(0, days.left(S.day) - COLUMN_PX), behavior: "smooth" });
  const syncing = p.sync?.system === "jira" && p.sync.on && jira.state === "synced";
  const isFirstTool = page.tools[0]?.id === tool.id;

  return <div className={styles.timeline}>
    <div className={styles.head}>
      <h2 className="nh-sr">{t("projectPlan.timeline")}</h2>
      <HeadSlot page={page} tool={tool}>
        <TimelineControls groupBy={groupBy} onGroupBy={setGroupBy} scale={scale} onScale={setScale} onToday={scrollToToday}>
          {rights.addStep && !isFirstTool && (
            <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={() => setAdding(true)}>+ {t("projectPlan.timelineAddStep")}</button>
          )}
        </TimelineControls>
      </HeadSlot>
    </div>
    {syncing && <p className={styles.note}>{t("projectPlan.timelineSyncNote")}</p>}
    {view.empty ? <p className={styles.note}>{t("projectPlan.timelineEmpty")}</p> : <div className={styles.frame}>
      <TimelineNames lines={lines} canEdit={rights.editStep} datesFor={datesFor} onDates={setDatesFor} />
      <TimelineGrid
        view={view} lines={lines} days={days} columnPx={COLUMN_PX} scroller={scroller}
        renderBar={(line) => <TimelineBar line={line} days={days} drag={drag} editable={rights.editStep(line.step)} onOpen={() => setOpen(line.step.id)} />}
      />
    </div>}
    {datesFor && p.steps.some((s) => s.id === datesFor) && <DatesForm
      key={datesFor} p={p} stepId={datesFor} today={S.day} f={f}
      onApply={(id, change) => { apply(id, change); setDatesFor(null); }} onCancel={() => setDatesFor(null)}
    />}
    {toast && <div className={styles.toast} role="status">
      <span>{toast.text}</span>
      <button type="button" onClick={toast.undo}>{t("projectPlan.toastUndo")}</button>
    </div>}
    {open && <StepPanel p={p} stepId={open} jira={jira} onClose={() => setOpen(null)} />}
    <CreateStepDialog p={p} open={adding} onClose={() => setAdding(false)} />
  </div>;
}
