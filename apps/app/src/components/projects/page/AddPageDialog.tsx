"use client";
// The "New page" dialog of a project: pick tools (or a ready-made page), then name the page. What it knows and sends is
// in usePageWizard.
import { useRef } from "react";
import { createPortal } from "react-dom";
import { useDialogKeys } from "@/components/ui/dialogKeys";
import { canCreate, canNext } from "@/features/projects/page-wizard";
import type { ReducedProject, ToolKind } from "@/features/projects/types";
import type { JiraRow } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { NamePageStep } from "./NamePageStep";
import { PickToolsStep } from "./PickToolsStep";
import { usePageWizard, type PageWizard } from "./usePageWizard";
import s from "./AddPageDialog.module.css";

export type AddPageDialogProps = {
  p: ReducedProject;
  open: boolean;
  onClose: () => void;
  onCreated: (pageId: string) => void;
  preselect?: { kind: ToolKind; toolId?: string };
  /** The company's connector row, supplied by the project view. */
  jira?: JiraRow;
};

/** On the body, so the app's top bar (and any layer it sits in) never covers the dialog's head. */
export function AddPageDialog(props: AddPageDialogProps) {
  if (!props.open) return null;
  const dialog = <WizardDialog {...props} />;
  return typeof document === "undefined" ? dialog : createPortal(dialog, document.body); // server markup (tests) stays in place
}

function WizardDialog(props: AddPageDialogProps) {
  const t = useT();
  const { onClose } = props;
  const w = usePageWizard(props);
  const { state, busy } = w;
  const panel = useRef<HTMLDivElement>(null);
  useDialogKeys(panel, () => { if (!w.isSending()) onClose(); });
  return (
    <div className={s.scrim}>
      <div
        ref={panel} tabIndex={-1} className={s.dialog} data-step={state.step}
        role="dialog" aria-modal="true" aria-label={t("projectPages.newPage")} aria-busy={busy}
      >
        <header className={s.head}>
          <h2>{t("projectPages.newPage")}</h2>
          <ol className={s.stepper}>
            <li aria-current={state.step === 1 ? "step" : undefined}><span>1</span>{t("projectPages.pickTools")}</li>
            <li aria-current={state.step === 2 ? "step" : undefined}><span>2</span>{t("projectPages.nameIt")}</li>
          </ol>
          <button type="button" className={s.close} disabled={busy} aria-label={t("projectPages.closeDialogLabel")} onClick={onClose}>×</button>
        </header>
        {state.step === 1 ? <PickToolsStep w={w} /> : <NamePageStep w={w} />}
        {w.error && <p role="alert" className={s.error}>{w.error}</p>}
        <WizardFoot w={w} onClose={onClose} />
      </div>
    </div>
  );
}

function WizardFoot({ w, onClose }: { w: PageWizard; onClose: () => void }) {
  const t = useT();
  const { state, dispatch, busy, locked } = w;
  const cancel = <>
    <span className={s.spacer} />
    <button type="button" disabled={busy} onClick={onClose}>{t("projectPages.cancel")}</button>
  </>;
  if (state.step === 1) {
    return (
      <footer className={s.foot}>
        {state.picks.length > 0 && <>
          <span>{t("projectPages.toolsPicked", { count: state.picks.length })}</span>
          <button type="button" onClick={() => dispatch({ type: "clear" })}>{t("projectPages.clear")}</button>
        </>}
        {cancel}
        <button type="button" className={s.primary} disabled={!canNext(state)} onClick={() => dispatch({ type: "next" })}>
          {t("projectPages.nextName")} →
        </button>
      </footer>
    );
  }
  return (
    <footer className={s.foot}>
      <button type="button" disabled={locked} onClick={() => dispatch({ type: "back" })}>‹ {t("projectPages.back")}</button>
      {cancel}
      <button type="button" className={s.primary} disabled={busy || !canCreate(state)} onClick={() => void w.create()}>
        {t(busy ? "projectPages.creatingPage" : "projectPages.createPage")}
      </button>
    </footer>
  );
}
