"use client";
import type { ContextDraft, ContextField } from "@/features/settings/context-draft";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import settings from "@/components/settings/settings.module.css";
import s from "./Setup.module.css";
import c from "./ContextPanel.module.css";

const LABEL: Record<ContextField, MessageKey> = {
  vision: "settingsSetupContext.fieldVision",
  mission: "settingsSetupContext.fieldMission",
  principles: "settingsSetupContext.fieldPrinciples",
  businessModel: "settingsSetupContext.fieldBusinessModel",
  complianceRules: "settingsSetupContext.fieldComplianceRules",
};

export function ContextProposal({ field, draft, now, text, accepted, onText, onToggle }: {
  field: ContextField; draft: ContextDraft; now: string; text: string; accepted: boolean;
  onText: (v: string) => void; onToggle: () => void;
}) {
  const t = useT();
  const cited = draft.fields[field]?.sources ?? [];
  const sources = draft.sources.filter((x) => cited.includes(x.id));
  const id = `context-${field}`;
  return (
    <li className={c.proposal} data-accepted={accepted || undefined} data-testid={`setup-context-field-${field}`}>
      <div className={c.proposalHead}>
        <label className={s.fieldLabel} htmlFor={id}>{t(LABEL[field])}</label>
        {accepted ? <span className={c.acceptedTag}>{t("settingsSetupContext.accepted")}</span> : null}
        <button type="button" className={s.textBtn} onClick={onToggle} data-testid={`setup-context-accept-${field}`}>
          {t(accepted ? "settingsSetupContext.undo" : "settingsSetupContext.accept")}
        </button>
      </div>
      <textarea id={id} className={settings.input} rows={field === "principles" || field === "complianceRules" ? 5 : 3} value={text} onChange={(e) => onText(e.target.value)} data-testid={`setup-context-text-${field}`} />
      {field === "principles" ? <span className={s.fieldHelp}>{t("settingsSetupContext.principlesHelp")}</span> : null}
      {now ? <p className={c.current}>{t("settingsSetupContext.current", { text: now.replaceAll("\n", " · ") })}</p> : null}
      <div className={c.sources}>
        <span className={c.sourcesLabel}>{t("settingsSetupContext.sources")}</span>
        <ul className={c.sourceList}>
          {sources.map((x) => (
            <li key={x.id}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a></li>
          ))}
        </ul>
      </div>
    </li>
  );
}
