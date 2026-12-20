"use client";
// The baseline form: a suggestion to take over, the number, what it measures and its unit; which way is better, the
// source and "no number is possible" behind a fold.
import { Fold } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import { betterText, type BaselineHint } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import type { BaselineFormState } from "./useBaselineForm";
import styles from "./Projects.module.css";

export function BaselineForm({ p, hint, form, editing, onCancel }: { p: ReducedProject; hint: BaselineHint | null; form: BaselineFormState; editing: boolean; onCancel: () => void }) {
  const t = useT();
  const locale = useLocale();
  const { none, setNone, metric, setMetric, unit, setUnit, value, setValue, better, setBetter, source, setSource, why, setWhy, applyHint, submit } = form;
  return (
    <form className={styles.form} onSubmit={submit} aria-label={t("projects.stageBaseline")}>
      {hint && !none && (
        <div className={styles.suggestRow}>
          <span className={styles.suggestLabel}>{t("projects.suggested")}</span>
          <span className={styles.suggestText}>{hint.metric}{hint.unit ? ", " + hint.unit : ""}{hint.better ? ", " + betterText(hint.better, locale) : ""}</span>
          <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={applyHint}>{t("projects.useIt")}</button>
        </div>
      )}
      {none ? (
        <label className="nh-field">
          <span className="nh-label">{t("projects.whyNot")}</span>
          <textarea className={`nh-input nh-textarea ${styles.textarea}`} value={why} onChange={(e) => setWhy(e.target.value)} />
        </label>
      ) : (
        <div className={styles.fields}>
          <label className={`nh-field ${styles.wide}`}>
            <span className="nh-label">{t("projects.whatMeasured")}</span>
            <input className={`nh-input ${styles.input}`} value={metric} onChange={(e) => setMetric(e.target.value)} placeholder={t("projects.metricPlaceholder")} />
          </label>
          <label className="nh-field">
            <span className="nh-label">{t("projects.todaysNumber")}</span>
            <input className={`nh-input ${styles.input}`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="42" />
          </label>
          <label className="nh-field">
            <span className="nh-label">{t("projects.unit")}</span>
            <input className={`nh-input ${styles.input}`} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={t("projects.unitPlaceholder")} />
          </label>
        </div>
      )}
      {/* Which way is better, the source and "no number is possible" are asked for, not shown (DESIGN_RULES §9). */}
      <Fold summary={t("projects.baselineMore")} name="baseline-more">
        {!none && (
          <>
            <fieldset className={styles.radios}>
              <legend className="nh-label">{t("projects.whichWay")}</legend>
              <label className="nh-check"><input type="radio" name={"better-" + p.id} checked={better === "down"} onChange={() => setBetter("down")} />{t("projects.lowerIsBetter")}</label>
              <label className="nh-check"><input type="radio" name={"better-" + p.id} checked={better === "up"} onChange={() => setBetter("up")} />{t("projects.higherIsBetter")}</label>
            </fieldset>
            <label className="nh-field">
              <span className="nh-label">{t("projects.baselineSource")}</span>
              <input className={`nh-input ${styles.input}`} value={source} onChange={(e) => setSource(e.target.value)} placeholder={t("projects.sourcePlaceholder")} />
            </label>
          </>
        )}
        <label className="nh-check">
          <input type="checkbox" checked={none} onChange={(e) => setNone(e.target.checked)} />
          {t("projects.noNumberIsPossible")}
        </label>
      </Fold>
      <span className={styles.actionRow}>
        <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm">{t("projects.saveBaseline")}</button>
        {editing && <button type="button" className={styles.quiet} onClick={onCancel}>{t("common.cancel")}</button>}
      </span>
    </form>
  );
}
