"use client";
// The form under an approver's moves: who was present at a council, and the words an answer needs. What is typed is useApproverAnswer's.
import { PRESENT_MAX } from "@/features/approvals/types";
import { noCategoryLabel, noCategorySub } from "@/features/cases/no";
import { useWorkspace } from "@/components/workspace/contexts";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import type { ApproverAnswer, WordsKind } from "./useApproverAnswer";
import styles from "@/components/inbox/YourMove.module.css";

/** `from`: who raised the idea; `returns`: a no returns it to them, a reason is all it needs. */
type FormProps = { a: ApproverAnswer; stepId: string; from: string; returns: boolean };

export function ApproverForm({ council, ...form }: FormProps & { council: boolean }) {
  const t = useT();
  const { a, stepId } = form;
  return (
    <div className={styles.form} role="group" aria-label={t("approvals.approve")} data-testid="approval-form">
      {council && <PresentField a={a} stepId={stepId} />}
      {a.error !== null && <p className={styles.error} role="alert" data-testid="approval-error">{a.error}</p>}
      {a.kind !== null && <WordsForm {...form} kind={a.kind} />}
    </div>
  );
}

function PresentField({ a, stepId }: Pick<FormProps, "a" | "stepId">) {
  const t = useT();
  const id = `present-${stepId}`;
  return (
    <>
      <label className={styles.formLabel} htmlFor={id}>{t("approvals.present")}</label>
      <input id={id} className={styles.field} type="number" inputMode="numeric" min={0} max={PRESENT_MAX} value={a.present}
        onChange={(e) => a.setPresent(e.target.value)} data-testid="approval-present" />
    </>
  );
}

const LABEL: Record<WordsKind, MessageKey> = { conditions: "approvals.conditions", back: "approvals.sendBack", refuse: "approvals.refuseReason" };
const SEND: Record<WordsKind, MessageKey> = { conditions: "approvals.approveConditions", back: "approvals.sendBack", refuse: "approvals.refuse" };

function WordsForm({ a, stepId, from, returns, kind }: FormProps & { kind: WordsKind }) {
  const t = useT();
  const reasonedNo = kind === "refuse" && !returns;
  const id = `approval-text-${stepId}`;
  const off = a.sent || !a.ready || !a.presentOk;
  return (
    <>
      {reasonedNo && <NoCategories a={a} />}
      <label className={styles.formLabel} htmlFor={id}>{t(reasonedNo ? "shell.noReasonLabel" : LABEL[kind], { from })}</label>
      <textarea id={id} className={styles.field} rows={3} value={a.text} onChange={(e) => a.setText(e.target.value)} data-testid="approval-text" autoFocus />
      {reasonedNo && <NoDetails a={a} stepId={stepId} />}
      <div className={styles.formRow}>
        <button type="button" className="nh-btn nh-btn-primary nh-btn-sm" disabled={off} data-testid="approval-send" onClick={a.confirm}>
          {t(SEND[kind])}
        </button>
        <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={a.close}>{t("common.cancel")}</button>
      </div>
    </>
  );
}

/** Why it is a no: one category. One without a second look clears the date. */
function NoCategories({ a }: { a: ApproverAnswer }) {
  const t = useT();
  const offered = a.no.categories.filter((x) => !x.hidden && x.id !== "duplicate");
  return (
    <div className={styles.options} role="group" aria-label={t("shell.noEyebrow")}>
      {offered.map((x) => {
        const pick = () => { a.setCategory(x.id); if (x.date === "none") a.setDate(""); };
        return (
          <button key={x.id} type="button" className={styles.option} aria-pressed={a.category === x.id} title={t(noCategorySub(x.id))} onClick={pick}>
            {t(noCategoryLabel(x.id))}
          </button>
        );
      })}
    </div>
  );
}

/** What would make it a yes, and the day of the second look where the category has one. */
function NoDetails({ a, stepId }: Pick<FormProps, "a" | "stepId">) {
  const t = useT();
  const id = `approval-if-${stepId}`;
  const { picked } = a.no;
  return (
    <>
      <label className={styles.formLabel} htmlFor={id}>{t("shell.noChangeIfLabel")}</label>
      <textarea id={id} className={styles.field} rows={2} value={a.changeIf} onChange={(e) => a.setChangeIf(e.target.value)} />
      {picked && picked.date !== "none" && <RevisitField a={a} stepId={stepId} required={picked.date === "required"} />}
    </>
  );
}

function RevisitField({ a, stepId, required }: Pick<FormProps, "a" | "stepId"> & { required: boolean }) {
  const t = useT();
  const { f } = useWorkspace();
  const id = `approval-date-${stepId}`;
  const { date, revisitDay } = a;
  const good = revisitDay !== null && !Number.isNaN(revisitDay);
  return (
    <>
      <label className={styles.formLabel} htmlFor={id}>{t(required ? "shell.noRevisitRequired" : "shell.noRevisitOptional")}</label>
      <input id={id} className={styles.field} type="date" min={a.tomorrow} value={date} onChange={(e) => a.setDate(e.target.value)} />
      {good && <p className={styles.note}>{t("shell.noRevisitHint", { date: f(revisitDay) })}</p>}
      {!good && date !== "" && <p className={styles.error}>{t("shell.noRevisitBad")}</p>}
    </>
  );
}
