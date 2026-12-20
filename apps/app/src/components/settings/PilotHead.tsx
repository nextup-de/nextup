"use client";
// The pilot report's header: the title, the week line and the CSV / PDF links (not when printing).
import { useFormat, useT } from "@/i18n/client";
import type { PilotReportView } from "./PilotReport";
import { pilotKey as key } from "./pilotLabels";
import styles from "./PilotReport.module.css";

export function PilotHead({ view, print }: { view: PilotReportView; print: boolean }) {
  const t = useT();
  const f = useFormat();
  const sel = view.selected;
  const lead = sel
    ? t(key("lead"), { week: sel.row.week, from: f.date(sel.row.from, "dayMonth"), to: f.date(sel.row.to, "day"), n: sel.row.pilotWeek })
    : null;
  return (
    <header className={styles.head}>
      <div>
        <h1>{t(key("title"))}</h1>
        {lead ? (
          <p className={styles.lead}>
            {lead}{sel?.row.running ? <span className={styles.mute}> · {t(key("soFar"))}</span> : null}
          </p>
        ) : null}
      </div>
      {!print && (view.csvHref || view.printHref) ? (
        <div className={styles.actions}>
          {view.csvHref ? <a className="nh-btn nh-btn-ghost nh-btn-sm" href={view.csvHref} download>{t(key("downloadCsv"))}</a> : null}
          {view.printHref ? <a className="nh-btn nh-btn-ghost nh-btn-sm" href={view.printHref} target="_blank" rel="noreferrer">{t(key("downloadPdf"))}</a> : null}
        </div>
      ) : null}
    </header>
  );
}
