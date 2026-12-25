"use client";
// The Set up window's first section: the draft's name and its start day (SetupDialog).
import { START_MOVE_DAYS } from "@/features/projects/permissions";
import { useWorkspace } from "@/components/workspace/contexts";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import styles from "./SetupDialog.module.css";
import type { SetupState } from "./useSetupDialog";

export function SetupProjectSection({ p, s }: { p: ReducedProject; s: SetupState }) {
  const { S } = useWorkspace();
  const t = useT();
  const { mayName, mayStart, title, setTitle, startIso, setStartIso, why, setWhy, startDay, days, moved, startBad, isoOf, change } = s;
  return (
    <section className={styles.section} aria-labelledby="setup-project">
      <h3 id="setup-project" className={styles.h3}>{t("projectDraft.setupProject")}</h3>
      {mayName && (
        <label className={styles.field}>
          <span>{t("projectDraft.setupName")}</span>
          <input className="nh-input" value={title} maxLength={200} onChange={(e) => change(() => setTitle(e.target.value))} />
        </label>
      )}
      {mayStart && (
        <div className={styles.start}>
          <label className={styles.field}>
            <span>{t("projectDraft.setupStart")}</span>
            <input className={`nh-input ${styles.date}`} type="date" min={isoOf(S.day + 1)} max={isoOf(p.openedDay + START_MOVE_DAYS)} value={startIso} onChange={(e) => change(() => setStartIso(e.target.value))} data-testid="setup-start-date" />
          </label>
          {startDay !== null && !startBad && <span className={styles.sub}>{t("projectDraft.setupStartIn2", { count: days })}</span>}
          {startBad && <span className="nh-error" role="alert">{t("projectDraft.setupStartBad", { days: START_MOVE_DAYS })}</span>}
          {moved && !startBad && (
            <label className={`${styles.field} ${styles.grow}`}>
              <span>{t("projectDraft.lateWhy")}</span>
              <input className="nh-input" value={why} maxLength={500} onChange={(e) => change(() => setWhy(e.target.value))} />
            </label>
          )}
        </div>
      )}
    </section>
  );
}
