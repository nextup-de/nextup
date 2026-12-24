"use client";
// The form a move on an idea's page opens under "Your move": why to take it back, why it matters or what is new, which desk to move it to.
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { useAct, useShell } from "@/components/workspace/contexts";
import type { ReducedCase } from "@/features/cases/reducer";
import { useT } from "@/i18n/client";
import type { MoveFormKind } from "./ideaMoves";
import styles from "@/components/inbox/YourMove.module.css";

/** Which form is open and what is typed in it. IdeaMove holds it, not the form, so it stays while the block shows the desk's or the approver's move. */
export function useMoveForm() {
  const [kind, setKind] = useState<MoveFormKind | null>(null);
  const [text, setText] = useState("");
  const [to, setTo] = useState("");
  return {
    kind, text, to, setText, setTo,
    open: (next: MoveFormKind) => { setKind(next); setText(""); setTo(""); },
    close: () => setKind(null),
  };
}

type FormProps = { c: ReducedCase; form: ReturnType<typeof useMoveForm> };
type Routes = readonly { id: string; type: string }[];

/** `routes`: the desks it may move to. */
export function MoveForm({ c, form, lead, routes }: FormProps & { lead: boolean; routes: Routes }) {
  if (form.kind === "withdraw") return <WithdrawForm c={c} form={form} />;
  if (form.kind === "why") return <WhyForm c={c} form={form} lead={lead} />;
  return <DeskForm c={c} form={form} routes={routes} />;
}

function FormFrame({ label, send, onCancel, children }: { label: string; send: ReactNode; onCancel: () => void; children: ReactNode }) {
  const t = useT();
  return (
    <div className={styles.form} role="group" aria-label={label}>
      {children}
      <div className={styles.formRow}>
        {send}
        <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={onCancel}>{t("common.cancel")}</button>
      </div>
    </div>
  );
}

function WithdrawForm({ c, form }: FormProps) {
  const t = useT();
  const act = useAct();
  const { showToast } = useShell();
  const onSend = () => { act.withdraw(c.id, form.text.trim()); form.close(); showToast(t("dashboard.detailWithdrawDone")); };
  const send = (
    <button type="button" className="nh-btn nh-btn-primary nh-btn-sm" data-testid="case-withdraw-confirm" onClick={onSend}>
      {t("dashboard.detailWithdrawConfirm")}
    </button>
  );
  return (
    <FormFrame label={t("dashboard.detailWithdraw")} send={send} onCancel={form.close}>
      <input className={styles.field} value={form.text} onChange={(e) => form.setText(e.target.value)} maxLength={500} autoFocus
        aria-label={t("dashboard.detailWithdrawWhy")} placeholder={t("dashboard.detailWithdrawWhy")}
        onKeyDown={(e) => { if (e.key === "Escape") form.close(); }} />
    </FormFrame>
  );
}

/** A lead says why it matters to their team, an employee what is new. */
function WhyForm({ c, form, lead }: FormProps & { lead: boolean }) {
  const t = useT();
  const act = useAct();
  const { showToast } = useShell();
  const onSend = () => {
    const why = form.text.trim();
    if (!why) return;
    if (lead) {
      act.affect(c.id, why);
      showToast(t("dashboard.detailNoted", { kind: t(c.kind === "idea" ? "dashboard.detailKindIdea" : "dashboard.detailKindProblem") }));
    } else {
      act.rescore(c.id, why);
      showToast(t("dashboard.detailRescored"));
    }
    form.close();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); onSend(); }
    if (e.key === "Escape") form.close();
  };
  const label = t(lead ? "dashboard.detailWhyAffects" : "dashboard.detailWhatIsNew");
  const send = (
    <button type="button" className="nh-btn nh-btn-primary nh-btn-sm" onClick={onSend} disabled={!form.text.trim()}>
      {t(lead ? "dashboard.detailConfirm" : "dashboard.detailReevaluateShort")}
    </button>
  );
  return (
    <FormFrame label={label} send={send} onCancel={form.close}>
      <input className={styles.field} value={form.text} onChange={(e) => form.setText(e.target.value)} autoFocus aria-label={label}
        placeholder={t(lead ? "dashboard.detailWhyPlaceholder" : "dashboard.detailNewPlaceholder")} onKeyDown={onKeyDown} />
    </FormFrame>
  );
}

function DeskForm({ c, form, routes }: FormProps & { routes: Routes }) {
  const t = useT();
  const act = useAct();
  const { showToast } = useShell();
  const onSend = () => { act.override(c.id, c.route?.id ?? null, form.to); form.close(); showToast(t("loopCase.moveDesk")); };
  const send = (
    <button type="button" className="nh-btn nh-btn-primary nh-btn-sm" disabled={!form.to} data-testid="case-move-desk-send" onClick={onSend}>
      {t("loopCase.moveDeskSend")}
    </button>
  );
  return (
    <FormFrame label={t("loopCase.moveDesk")} send={send} onCancel={form.close}>
      <select className={styles.field} value={form.to} onChange={(e) => form.setTo(e.target.value)} aria-label={t("loopCase.moveDeskLabel")} autoFocus>
        <option value="">{t("loopCase.moveDeskPick")}</option>
        {routes.map((r) => <option key={r.id} value={r.id}>{r.type}</option>)}
      </select>
    </FormFrame>
  );
}
