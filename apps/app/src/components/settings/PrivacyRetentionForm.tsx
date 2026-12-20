"use client";
// Data and privacy card: what is kept how long (assistant turns, idea drafts, closed cases, audit log) and when
// the clean-up last ran. Shortening a rule asks first (PrivacyConfirmDialog).
import { SectionCard } from "@/components/ui/elements";
import type { RetentionKind } from "@/features/privacy/retention";
import { useFormat, useT } from "@/i18n/client";
import type { PrivacyPageData } from "@/server/actions/settings/privacy";
import { msg } from "./privacyKeys";
import { Foot, Row } from "./SettingsParts";
import type { PrivacyState } from "./usePrivacySettings";
import s from "./settings.module.css";
import p from "./PrivacySettings.module.css";

export function PrivacyRetentionForm({ v, data }: { v: PrivacyState; data: PrivacyPageData }) {
  const t = useT();
  const f = useFormat();
  const { form, setForm, errors, status, pending, submit } = v;
  const num = (kind: RetentionKind, tid: string, value: number, set: (n: number) => void, disabled = false) => (
    <input className={s.input} data-size="num" type="number" inputMode="numeric" value={Number.isNaN(value) ? "" : value} disabled={disabled}
      id={`privacy-${tid}`} aria-invalid={errors[kind] ? true : undefined} data-testid={`settings-privacy-rule-${tid}`}
      onChange={(e) => set(e.target.value === "" ? NaN : Number(e.target.value))} />
  );
  const err = (kind: RetentionKind) => (errors[kind] ? t(msg(errors[kind]!)) : undefined);
  const lr = data.lastRun;
  const removed = lr?.removed ?? {};
  return (
    <form onSubmit={submit} noValidate>
      <SectionCard name="kept" title={t("settingsPrivacy.cardKept")}>
        <Row id="privacy-assist" label={t("settingsPrivacy.ruleAssist")} wide help={t("settingsPrivacy.ruleAssistHelp")} error={err("assist_turns")}>
          <div className={s.inline}>{num("assist_turns", "assist", form.assistDays, (n) => setForm({ ...form, assistDays: n }))}<span className={s.unit}>{t("settingsPrivacy.daysUnit")}</span></div>
        </Row>
        <Row id="privacy-drafts" label={t("settingsPrivacy.ruleDrafts")} wide help={t("settingsPrivacy.ruleDraftsHelp")} error={err("idea_drafts")}>
          <div className={s.inline}>{num("idea_drafts", "drafts", form.draftDays, (n) => setForm({ ...form, draftDays: n }))}<span className={s.unit}>{t("settingsPrivacy.daysUnit")}</span></div>
        </Row>
        <Row label={t("settingsPrivacy.ruleCases")} wide help={t("settingsPrivacy.ruleCasesHelp")} error={err("closed_cases")}>
          <div className={s.inline}>
            <span className={p.segment} role="radiogroup" aria-label={t("settingsPrivacy.ruleCases")}>
              {(["keep", "remove"] as const).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={form.closedCases === m} className={s.soft}
                  data-on={form.closedCases === m || undefined}
                  data-testid={`settings-privacy-cases-${m}`} onClick={() => setForm({ ...form, closedCases: m })}>
                  {t(m === "keep" ? "settingsPrivacy.caseKeep" : "settingsPrivacy.caseRemove")}
                </button>
              ))}
            </span>
            {num("closed_cases", "cases", form.closedMonths, (n) => setForm({ ...form, closedMonths: n }), form.closedCases === "keep")}
            <span className={s.unit}>{t("settingsPrivacy.monthsUnit")}</span>
          </div>
        </Row>
        <Row label={t("settingsPrivacy.ruleAudit")} wide><span>{t("settingsPrivacy.ruleAuditValue")}</span></Row>
        {data.lastFailure ? (
          <p className={s.fieldError} role="alert" data-testid="settings-privacy-last-failure">
            {t("settingsPrivacy.lastFailure", { date: data.lastFailure.at ? f.date(data.lastFailure.at, "dateTime") : "-", error: data.lastFailure.error })}
            {data.lastFailure.warn ? ` ${t("settingsPrivacy.lastFailureWarn")}` : ""}
          </p>
        ) : null}
        <Foot status={status?.text} tone={status?.error ? "error" : undefined} statusTestId="settings-privacy-status">
          <p className={s.status} data-testid="settings-privacy-last-run">
            {lr?.at
              ? `${t("settingsPrivacy.lastRun", { date: f.date(lr.at, "dateTime") })} · ${t("settingsPrivacy.lastRunRemoved", { turns: f.number(removed.assistTurns ?? 0), drafts: f.number(removed.drafts ?? 0), cases: f.number(removed.cases ?? 0), outbox: f.number(removed.outbox ?? 0), teamsLinks: f.number(removed.teamsLinks ?? 0) })}`
              : t("settingsPrivacy.lastRunNone")}
          </p>
          <button className={s.save} type="submit" disabled={pending} data-testid="settings-privacy-save-rules">
            {pending ? t("settingsPrivacy.saving") : t("settingsPrivacy.save")}
          </button>
        </Foot>
      </SectionCard>
    </form>
  );
}
