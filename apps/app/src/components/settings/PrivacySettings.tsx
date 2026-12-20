"use client";
// /settings/privacy: the four cards of the Data and privacy page (GDP D18, spec 05). Company totals only (D7).
// Shortening a rule asks first and names how many rows the next run removes.
// State lives in usePrivacySettings; the cards and dialogs are the Privacy* files next to this one.
import { SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import type { PrivacyPageData } from "@/server/actions/settings/privacy";
import { PrivacyAgreementCard } from "./PrivacyAgreementCard";
import { PrivacyConfirmDialog } from "./PrivacyConfirmDialog";
import { PrivacyDeliveredDialog } from "./PrivacyDeliveredDialog";
import { PrivacyExportsCard } from "./PrivacyExportsCard";
import { PrivacyRetentionForm } from "./PrivacyRetentionForm";
import { Foot, SettingsHead } from "./SettingsParts";
import { usePrivacySettings } from "./usePrivacySettings";
import s from "./settings.module.css";

type Props = { slug: string; companyName: string; data: PrivacyPageData };

export function PrivacySettings({ slug, companyName, data }: Props) {
  const t = useT();
  const v = usePrivacySettings(slug, data);
  const { shots, shotStatus, pending, toggleShots, marking, confirm } = v;

  return (
    <div className={s.page}>
      <SettingsHead title={t("settingsPrivacy.navLabel")} lede={t("settingsPrivacy.lede", { company: companyName })} />

      <PrivacyAgreementCard dpaSignedAt={data.dpaSignedAt} />

      <PrivacyRetentionForm v={v} data={data} />

      <SectionCard name="screenshots" title={t("settingsPrivacy.cardScreenshots")}>
        <label className={s.switch}>
          <input type="checkbox" role="switch" checked={shots} disabled={pending} onChange={(e) => toggleShots(e.target.checked)} data-testid="settings-privacy-screenshots" />
          {t("settingsPrivacy.screenshotsSwitch")}
        </label>
        <p className={s.help}>{t("settingsPrivacy.screenshotsHelp")}</p>
        {shotStatus ? <Foot status={shotStatus.text} tone={shotStatus.error ? "error" : undefined}>{null}</Foot> : null}
      </SectionCard>

      <PrivacyExportsCard v={v} slug={slug} data={data} />

      {marking ? <PrivacyDeliveredDialog v={v} marking={marking} /> : null}
      {confirm ? <PrivacyConfirmDialog v={v} confirm={confirm} /> : null}
    </div>
  );
}
