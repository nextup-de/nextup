"use client";
import { useState } from "react";
import { CONTEXT_FIELDS, type ContextDraft, type ContextField } from "@/features/settings/context-draft";
import type { CompanyForm } from "@/features/settings/company-forms";
import { useT } from "@/i18n/client";
import { discardContextDraftAction } from "@/server/actions/settings/setup-context";
import { ContextProposal } from "./ContextProposal";
import { Refusal } from "./Refusal";
import { useContextAct } from "./useContextAct";
import s from "./Setup.module.css";
import c from "./ContextPanel.module.css";

/** The profile's value of a field as the form sends it. */
const profileValue = (p: CompanyForm["profile"], f: ContextField): string => (f === "principles" ? p.principles.join("\n") : p[f]);

export function ContextReview({ slug, formId, draft, profile, pending, demo, onDirty }: {
  slug: string; formId: string; draft: ContextDraft; profile: CompanyForm["profile"]; pending: boolean; demo?: boolean; onDirty: (dirty: boolean) => void;
}) {
  const t = useT();
  const act = useContextAct();
  const fields = CONTEXT_FIELDS.filter((f) => draft.fields[f]);
  const [texts, setTexts] = useState<Partial<Record<ContextField, string>>>(() => Object.fromEntries(fields.map((f) => [f, draft.fields[f]?.text ?? ""])));
  const [accepted, setAccepted] = useState<ContextField[]>([]);
  const on = (f: ContextField) => accepted.includes(f);
  const accept = (f: ContextField) => { setAccepted((a) => (a.includes(f) ? a : [...a, f])); onDirty(true); };
  const toggle = (f: ContextField) => {
    const next = on(f) ? accepted.filter((x) => x !== f) : [...accepted, f];
    setAccepted(next);
    onDirty(next.length > 0);
  };
  return (
    <>
      <h3 className={c.reviewTitle}>{t("settingsSetupContext.reviewTitle")}</h3>
      <p className={s.fieldHelp}>{t("settingsSetupContext.reviewText")}</p>
      <ul className={c.proposals}>
        {fields.map((f) => (
          <ContextProposal key={f} field={f} draft={draft} now={profileValue(profile, f)} text={texts[f] ?? ""} accepted={on(f)}
            onText={(v) => { setTexts((x) => ({ ...x, [f]: v })); accept(f); }} onToggle={() => toggle(f)} />
        ))}
      </ul>
      {fields.map((f) => <input key={f} type="hidden" form={formId} name={f} value={on(f) ? (texts[f] ?? "") : profileValue(profile, f)} />)}
      <input type="hidden" form={formId} name="contextAccepted" value={accepted.join(",")} />
      <p className={s.fieldHelp}>{t("settingsSetupContext.reviewShared")}</p>
      <Refusal error={act.error} />
      <div className={s.formFoot}>
        <button type="button" className={s.textBtn} disabled={act.pending || demo} onClick={() => { onDirty(false); act.run(() => discardContextDraftAction(slug)); }} data-testid="setup-context-discard">
          {act.pending ? t("settingsSetupContext.discarding") : t("settingsSetupContext.discard")}
        </button>
        <span className={c.saveSide}>
          {accepted.length === 0 ? <span className={s.fieldHelp}>{t("settingsSetupContext.noneAccepted")}</span> : null}
          <button type="submit" form={formId} className={c.primary} disabled={pending || demo || accepted.length === 0} data-testid="setup-context-save">
            {t("settingsSetupContext.saveAccepted")}
          </button>
        </span>
      </div>
    </>
  );
}
