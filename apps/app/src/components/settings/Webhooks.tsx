"use client";
// Settings -> Webhooks: the send switch, the subscriptions with a create/edit drawer, the shown-once secret
// box and the deliveries with Retry. Every change calls an action from server/actions/settings/webhooks.ts.
// State lives in useWebhooks; the cards, drawer and dialogs are the Webhook* files next to this one.
import { Banner, SectionCard } from "@/components/ui/elements";
import type { DeliveryView } from "@/features/api/webhook-form";
import { useT } from "@/i18n/client";
import { setWebhooksSendingAction } from "@/server/actions/settings/webhooks";
import { useWebhooks } from "./useWebhooks";
import { WebhookConfirm } from "./WebhookConfirm";
import { WebhookDeliveriesCard } from "./WebhookDeliveriesCard";
import { WebhookDrawer } from "./WebhookDrawer";
import { WebhookSecretBox } from "./WebhookSecretBox";
import { WebhookSubsCard } from "./WebhookSubsCard";
import s from "./settings.module.css";
import styles from "./Webhooks.module.css";

export type WebhookView = { id: string; url: string; host: string; events: string[]; on: boolean; secretCount: number; lastStatus: DeliveryView["status"] | null };
type Props = { slug: string; sending: boolean; subs: WebhookView[]; deliveries: DeliveryView[]; docsHref: string };

export function Webhooks({ slug, sending, subs, deliveries, docsHref }: Props) {
  const t = useT();
  const v = useWebhooks(slug);
  const { open, error, note, secret, pending, run } = v;

  return (
    <div className={s.page}>
      <div data-testid="settings-webhooks-send">
        <SectionCard name="send" title={t("settingsWebhooks.sendTitle")} hint={t("settingsWebhooks.sendHint")}>
          <label className={s.switch}>
            <input type="checkbox" checked={sending} disabled={pending} data-testid="settings-webhooks-switch"
              onChange={(e) => run(() => setWebhooksSendingAction(slug, e.currentTarget.checked))} />
            {t("settingsWebhooks.sendLabel")}
          </label>
        </SectionCard>
      </div>

      {error && !open ? <div data-testid="settings-webhooks-error"><Banner tone="error">{t(error)}</Banner></div> : null}
      {note ? <div role="status" data-testid="settings-webhooks-note"><Banner tone="info">{t(note)}</Banner></div> : null}

      {secret && !open ? (
        <div data-testid="settings-webhooks-secret">
          <SectionCard name="secret" title={t("settingsWebhooks.secretTitle")}><WebhookSecretBox v={v} /></SectionCard>
        </div>
      ) : null}

      <WebhookSubsCard v={v} sending={sending} subs={subs} />

      {open ? <WebhookDrawer v={v} slug={slug} /> : null}

      <WebhookConfirm v={v} slug={slug} />

      <WebhookDeliveriesCard v={v} slug={slug} deliveries={deliveries} />

      <div data-testid="settings-webhooks-signature">
        <SectionCard name="signature" title={t("settingsWebhooks.sigTitle")}>
          <p className={styles.body}>{t("settingsWebhooks.sigBody")}</p>
          <a className={styles.link} href={docsHref}>{t("settingsWebhooks.sigLink")}</a>
        </SectionCard>
      </div>
    </div>
  );
}
