"use client";
// Recording a check's number: the number, what it reads as, a note and the impact figures behind a fold, and on the
// server a CSV file instead.
import { useWorkspace } from "@/components/workspace/contexts";
import { Fold } from "@/components/ui/elements";
import type { CheckDue } from "@/features/projects/types";
import { changeText } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { VerdictChip } from "./parts";
import { IMPACT_FIELDS } from "./measureInput";
import type { MeasureCheckState } from "./useMeasureCheck";
import styles from "./Projects.module.css";

export function CheckRecord({ c, mc }: { c: CheckDue; mc: MeasureCheckState }) {
  const { serverMode } = useWorkspace();
  const t = useT();
  const locale = useLocale();
  const { value, setValue, note, setNote, impact, setImpact, importing, setImporting, importMsg, unit, v, preview, submit, importFile } = mc;
  return (
    <>
      <form className={styles.measureForm} aria-label={t("projects.recordCheck", { check: c.check })} onSubmit={submit}>
        <label className="nh-field">
          <span className="nh-label">{t("projects.numberNow")}{unit ? " (" + unit.trim() + ")" : ""}</span>
          <input className={`nh-input ${styles.input}`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={v === null}>{t("projects.recordShort")}</button>
        {serverMode && (
          <button type="button" className={styles.quietLink} data-testid={"measure-import-" + c.check} aria-expanded={importing} onClick={() => setImporting(!importing)}>{t("projects.importFromFile")}</button>
        )}
        {preview && (
          <span className={styles.preview} role="status">
            {t("projects.readsAs")} <VerdictChip verdict={preview.verdict} /> {changeText(preview.changePct, locale)}
          </span>
        )}
        <div className={styles.foldRow}>
          <Fold summary={t(serverMode ? "projects.impactAndNote" : "projects.noteSummary")} name={"measure-more-" + c.check}>
            <label className={`nh-field ${styles.grow}`}>
              <span className="nh-label">{t("projects.noteField")}</span>
              <input className={`nh-input ${styles.input}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("projects.baselineSource")} />
            </label>
            {serverMode && IMPACT_FIELDS.map(([key, msg]) => (
              <label key={key} className="nh-field">
                <span className="nh-label">{t(msg)}</span>
                <input className={`nh-input ${styles.input}`} inputMode="decimal" value={impact[key] ?? ""} onChange={(e) => setImpact({ ...impact, [key]: e.target.value })} />
              </label>
            ))}
          </Fold>
        </div>
      </form>
      {importing && serverMode && (
        <div className={styles.measureForm}>
          <label className={`nh-field ${styles.grow}`}>
            <span className="nh-label">{t("projects.importFileLabel")}</span>
            <input className={`nh-input ${styles.input}`} type="file" accept=".csv,text/csv,text/plain" onChange={(e) => { const input = e.target; void importFile(input.files?.[0]).then(() => { input.value = ""; }); }} />
          </label>
          {importMsg.length > 0 && <ul className={styles.muted} role="status">{importMsg.map((line, i) => <li key={i}>{line}</li>)}</ul>}
        </div>
      )}
    </>
  );
}
