"use client";
// The shown-once webhook secret with a Done button. A new secret shows on the page; one from Rotate shows
// inside the open drawer, which would cover the page.
import { SecretOnce } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import type { WebhooksState } from "./useWebhooks";
import s from "./settings.module.css";
import styles from "./Webhooks.module.css";

export function WebhookSecretBox({ v }: { v: WebhooksState }) {
  const t = useT();
  const { secret, setSecret } = v;
  return secret ? (
    <>
      <SecretOnce value={secret} note={t("settingsWebhooks.secretHint")} copyLabel={t("settingsWebhooks.copy")} copiedLabel={t("settingsWebhooks.copied")} testId="settings-webhooks-secret-value" />
      <div className={styles.actions}>
        <button className={s.soft} type="button" onClick={() => setSecret(null)}>{t("settingsWebhooks.secretDone")}</button>
      </div>
    </>
  ) : null;
}
