"use client";
// Data and privacy card: the data processing agreement, where the data is, who may reach it.
import { SectionCard } from "@/components/ui/elements";
import { useFormat, useT } from "@/i18n/client";
import p from "./PrivacySettings.module.css";

export function PrivacyAgreementCard({ dpaSignedAt }: { dpaSignedAt: string | null }) {
  const t = useT();
  const f = useFormat();
  return (
    <div data-testid="settings-privacy-agreement">
      <SectionCard name="agreement" title={t("settingsPrivacy.cardAgreement")}>
        <dl className={p.facts}>
          <div className={p.fact}>
            <dt className={p.factLabel}>{t("settingsPrivacy.agreement")}</dt>
            <dd className={`${p.factValue} ${dpaSignedAt ? "" : p.warn}`}>
              {dpaSignedAt ? t("settingsPrivacy.agreementSigned", { date: f.date(dpaSignedAt, "day") }) : t("settingsPrivacy.agreementNone")}
            </dd>
          </div>
          <div className={p.fact}><dt className={p.factLabel}>{t("settingsPrivacy.where")}</dt><dd className={p.factValue}>{t("settingsPrivacy.whereValue")}</dd></div>
          <div className={p.fact}><dt className={p.factLabel}>{t("settingsPrivacy.personnel")}</dt><dd className={p.factValue}>{t("settingsPrivacy.personnelValue")}</dd></div>
        </dl>
      </SectionCard>
    </div>
  );
}
