"use client";
// The pilot report for the selected week: the week switch (not when printing), the running and no-cases lines,
// the tiles and the other numbers.
import Link from "next/link";
import { SectionCard } from "@/components/ui/elements";
import { useFormat, useT } from "@/i18n/client";
import type { PilotReportView, SelectedWeek } from "./PilotReport";
import { pilotKey as key, OTHER_LABEL, pilotNum } from "./pilotLabels";
import { PilotTiles } from "./PilotTiles";
import styles from "./PilotReport.module.css";

export function PilotSelectedWeek({ view, sel, print }: { view: PilotReportView; sel: SelectedWeek; print: boolean }) {
  const t = useT();
  const f = useFormat();
  const nav = (href: string | null, label: string, glyph: string) =>
    href ? <Link href={href} className={styles.step} aria-label={label}>{glyph}</Link> : <span className={styles.step} aria-hidden="true" data-off="">{glyph}</span>;
  const base = `/${view.slug}/settings/pilot-report`;
  const weekHref = (monday: string | null) => (monday ? `${base}?week=${monday}` : null);
  return (
    <>
      {!print ? (
        <div className={styles.switch}>
          {nav(weekHref(sel.prev), t(key("prevWeek")), "‹")}
          <span>{t(key("colWeek"))} {sel.row.week}</span>
          {nav(weekHref(sel.next), t(key("nextWeek")), "›")}
        </div>
      ) : null}
      {sel.row.running ? <p className={styles.mute}>{t(key("runningWeek"), { time: f.date(sel.asOf, "time") })}</p> : null}
      {sel.metrics.find((m) => m.key === "casesPer10")?.value === 0 ? <p className={styles.mute}>{t(key("noCases"))}</p> : null}

      <PilotTiles sel={sel} promiseDays={view.promiseDays} hasBaseline={Boolean(view.baseline)} />

      <SectionCard title={t(key("otherMetrics"))} name="other">
        <dl className={styles.others}>
          {sel.metrics.filter((m) => OTHER_LABEL[m.key]).map((m) => (
            <div key={m.key} className={styles.other}>
              <dt>{t(key(OTHER_LABEL[m.key]))}</dt>
              <dd>{m.hidden ? t(key("tooFewToShow")) : m.note === "not-recorded" ? t(key("notRecorded")) : pilotNum(f, m.value)}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>
    </>
  );
}
