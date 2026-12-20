"use client";
// The company context draft on setup's Company step (Paper: "Pilot 02 · Routing and setup"): what is connected,
// the start button, the wait, and the review. A review's fields sit in this card and belong to the step's form
// through `form`, because saveCompanyAction replaces the whole profile: an accepted field sends its text,
// any other sends what the profile holds now.
import { CONTEXT_FIELDS, type ContextError, type ContextField } from "@/features/settings/context-draft";
import type { MessageKey } from "@/i18n";
import type { CompanyForm } from "@/features/settings/company-forms";
import { useT } from "@/i18n/client";
import type { ContextPanelData } from "@/server/setup-context";
import { ContextConnected } from "./ContextConnected";
import { ContextReview } from "./ContextReview";
import { ContextStart } from "./ContextStart";
import { ContextWaiting } from "./ContextWaiting";
import { StepCard } from "./StepCard";
import s from "./Setup.module.css";
import c from "./ContextPanel.module.css";

const WHY: Record<ContextError, MessageKey> = {
  gate_closed: "settingsSetupContext.errGate",
  no_source: "settingsSetupContext.errSource",
  no_hits: "settingsSetupContext.errHits",
  model_failed: "settingsSetupContext.errModel",
  bad_answer: "settingsSetupContext.errAnswer",
  interrupted: "settingsSetupContext.errInterrupted",
  expired: "settingsSetupContext.expired",
};

/** The fields a draft proposes: the step's form leaves their hidden values to the review. */
export const draftedFields = (d: ContextPanelData): ContextField[] => CONTEXT_FIELDS.filter((f) => d.status === "ready" && d.draft?.fields[f]);

export function ContextPanel({ slug, formId, data, profile, pending, demo, onDirty }: {
  slug: string; formId: string; data: ContextPanelData; profile: CompanyForm["profile"]; pending: boolean; demo?: boolean; onDirty: (dirty: boolean) => void;
}) {
  const t = useT();
  const draft = data.status === "ready" ? data.draft : null;
  // A new draft, or one with fields taken out, starts its review afresh.
  const draftKey = draft ? `${data.finishedOn}:${CONTEXT_FIELDS.filter((f) => draft.fields[f]).join(",")}` : "";
  return (
    <div id="context" className={c.anchor} data-testid="setup-context" data-status={data.status}>
      <StepCard title={t("settingsSetupContext.title")} text={t("settingsSetupContext.text")}>
        {data.status === "notUsed" ? (
          <>
            <ContextConnected data={data} />
            <p className={s.fieldHelp} data-testid="setup-context-not-used">{t("settingsSetupContext.notUsed")}</p>
          </>
        ) : null}
        {data.status === "idle" ? <ContextStart slug={slug} data={data} demo={demo} /> : null}
        {data.status === "running" ? <ContextWaiting data={data} /> : null}
        {data.status === "failed" ? (
          <>
            <div className={c.failed} role="alert" data-testid="setup-context-failed">
              <strong>{t("settingsSetupContext.failedTitle")}</strong>
              {data.error ? <span>{t(WHY[data.error])}</span> : null}
            </div>
            <ContextStart slug={slug} data={data} demo={demo} again />
          </>
        ) : null}
        {draft ? <ContextReview key={draftKey} slug={slug} formId={formId} draft={draft} profile={profile} pending={pending} demo={demo} onDirty={onDirty} /> : null}
        {data.status === "ready" && !draft ? (
          <>
            <p className={s.fieldHelp} data-testid="setup-context-settled">{t(data.reviewed ? "settingsSetupContext.reviewed" : "settingsSetupContext.expired")}</p>
            {data.sourceOn && data.aiOn ? <ContextStart slug={slug} data={data} demo={demo} again /> : null}
          </>
        ) : null}
      </StepCard>
    </div>
  );
}
