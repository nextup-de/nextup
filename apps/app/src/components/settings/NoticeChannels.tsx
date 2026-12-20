"use client";
// The notifications card that sets, per notice group, which channel a notice goes out on.
import { useActionState } from "react";
import { SectionCard } from "@/components/ui/elements";
import type { NoticeChannelRule } from "@/features/notify/channels";
import type { NotifyGroup } from "@/features/notify/digest";
import { NOTICE_GROUP_ORDER, NOTICE_RULE_ORDER, noticeRuleField } from "@/features/settings/notifications";
import { refusalOf } from "@/server/actions/result";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { saveNoticeChannelsAction } from "@/server/actions/settings/notifications";
import type { SettingsFormState } from "@/server/actions/settings/company";
import { Foot } from "./SettingsParts";
import s from "./settings.module.css";
import styles from "./NotificationsSettings.module.css";

const GROUP_LABEL: Record<NotifyGroup, MessageKey> = {
  raised: "settingsNotifications.noticeGroupRaised",
  loop: "settingsNotifications.noticeGroupLoop",
  reminders: "settingsNotifications.noticeGroupReminders",
  digest: "settingsNotifications.noticeGroupDigest",
};
const RULE_LABEL: Record<NoticeChannelRule, MessageKey> = {
  "teams-else-mail": "settingsNotifications.noticeRuleTeamsElseMail",
  mail: "settingsNotifications.noticeRuleMail",
  both: "settingsNotifications.noticeRuleBoth",
};

export function NoticeChannels({ slug, rules }: { slug: string; rules: Record<NotifyGroup, NoticeChannelRule> }) {
  const t = useT();
  const [state, act, pending] = useActionState<SettingsFormState, FormData>(saveNoticeChannelsAction.bind(null, slug), null);
  const bad = refusalOf(state);
  const status = bad ? t(bad.error) : state?.ok ? t("settingsNotifications.saved") : undefined;
  return (
    <SectionCard name="notices" title={t("settingsNotifications.noticesTitle")} hint={t("settingsNotifications.noticesHint")}>
      <form action={act} className={styles.form} data-testid="settings-notices-form">
        <ul className={styles.rules}>
          {NOTICE_GROUP_ORDER.map((group) => (
            <li key={group} className={styles.rule}>
              <label htmlFor={`notice-rule-${group}`}>{t(GROUP_LABEL[group])}</label>
              <select id={`notice-rule-${group}`} className={s.input} name={noticeRuleField(group)} defaultValue={rules[group]} data-testid={`settings-notices-rule-${group}`}>
                {NOTICE_RULE_ORDER.map((rule) => <option key={rule} value={rule}>{t(RULE_LABEL[rule])}</option>)}
              </select>
            </li>
          ))}
        </ul>
        <Foot status={status} tone={bad ? "error" : undefined} statusTestId={bad ? "settings-notices-error" : state?.ok ? "settings-notices-saved" : undefined}>
          <button className={s.save} type="submit" disabled={pending} data-testid="settings-notices-save">
            {t("settingsNotifications.noticesSave")}
          </button>
        </Foot>
      </form>
    </SectionCard>
  );
}
