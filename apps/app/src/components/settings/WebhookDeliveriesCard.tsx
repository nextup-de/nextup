"use client";
// Webhooks card: the latest deliveries (time, event, address, try, status) with Retry on a failed one.
import { DataTable, SectionCard } from "@/components/ui/elements";
import type { DeliveryView } from "@/features/api/webhook-form";
import { useT } from "@/i18n/client";
import { retryDeliveryAction } from "@/server/actions/settings/webhooks";
import type { WebhooksState } from "./useWebhooks";
import { hhmm, stamp, STATUS_LABEL } from "./webhookLabels";
import s from "./settings.module.css";
import styles from "./Webhooks.module.css";

export function WebhookDeliveriesCard({ v, slug, deliveries }: { v: WebhooksState; slug: string; deliveries: DeliveryView[] }) {
  const t = useT();
  const { pending, run } = v;
  return (
    <div data-testid="settings-webhooks-deliveries">
      <SectionCard name="deliveries" title={t("settingsWebhooks.deliveriesTitle")} hint={t("settingsWebhooks.deliveriesHint")}>
        {deliveries.length === 0 ? <p className={s.empty}>{t("settingsWebhooks.deliveriesNone")}</p> : (
          <DataTable
            rows={deliveries}
            rowKey={(d) => d.id}
            empty={t("settingsWebhooks.deliveriesNone")}
            columns={[
              { key: "time", header: t("settingsWebhooks.colTime"), width: "150px", render: (d) => <time dateTime={d.at} data-testid={`settings-webhooks-delivery-${d.id}`}>{stamp(d.at)}</time> },
              { key: "event", header: t("settingsWebhooks.colEvent"), render: (d) => <span className={s.mono}>{d.event}</span> },
              { key: "host", header: t("settingsWebhooks.colAddress"), render: (d) => d.host },
              { key: "try", header: t("settingsWebhooks.colTry"), width: "60px", render: (d) => d.attempt },
              {
                key: "status", header: t("settingsWebhooks.colStatus"), width: "minmax(0, 1.2fr)",
                render: (d) => (
                  <span className={styles.statusCell}>
                    <span className={styles.pill} data-status={d.status}>{t(STATUS_LABEL[d.status], { time: d.nextAt ? hhmm(d.nextAt) : "" })}</span>
                    {d.detail ? <span className={styles.detail}>{d.detail}</span> : null}
                  </span>
                ),
              },
              {
                key: "retry", header: "", width: "110px",
                render: (d) => (d.status === "failed" ? (
                  <button className={s.soft} type="button" disabled={pending} data-testid={`settings-webhooks-retry-${d.id}`}
                    onClick={() => run(() => retryDeliveryAction(slug, d.id), undefined, "settingsWebhooks.queued")}>
                    {t("settingsWebhooks.retry")}
                  </button>
                ) : null),
              },
            ]}
          />
        )}
      </SectionCard>
    </div>
  );
}
