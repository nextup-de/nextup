"use client";
// Webhooks card: the subscriptions (address, events, on/off and last delivery) with Add and Edit.
import { Banner, DataTable, SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import type { WebhooksState } from "./useWebhooks";
import { STATUS_LABEL } from "./webhookLabels";
import type { WebhookView } from "./Webhooks";
import s from "./settings.module.css";
import styles from "./Webhooks.module.css";

export function WebhookSubsCard({ v, sending, subs }: { v: WebhooksState; sending: boolean; subs: WebhookView[] }) {
  const t = useT();
  const { show } = v;
  return (
    <div data-testid="settings-webhooks-subs">
      <SectionCard
        name="subs"
        title={t("settingsWebhooks.subsTitle")}
        action={<button className={s.save} type="button" onClick={() => show("new")} data-testid="settings-webhooks-add">{t("settingsWebhooks.add")}</button>}
      >
        {!sending ? <Banner tone="warn">{t("settingsWebhooks.sendOff")}</Banner> : null}
        {subs.length === 0 ? <p className={s.empty}>{t("settingsWebhooks.subsNone")}</p> : (
          <DataTable
            rows={subs}
            rowKey={(w) => w.id}
            empty={t("settingsWebhooks.subsNone")}
            columns={[
              { key: "url", header: t("settingsWebhooks.colAddress"), width: "minmax(0, 2fr)", render: (w) => <span className={s.mono} data-testid={`settings-webhooks-sub-${w.id}`}>{w.url}</span> },
              { key: "events", header: t("settingsWebhooks.colEvents"), width: "80px", render: (w) => w.events.length },
              {
                key: "state", header: t("settingsWebhooks.colStatus"),
                render: (w) => (
                  <span className={styles.pills}>
                    <span className={styles.pill} data-status={w.on ? "sent" : "skipped"}>{w.on ? t("settingsWebhooks.on") : t("settingsWebhooks.off")}</span>
                    {w.lastStatus ? <span className={styles.pill} data-status={w.lastStatus}>{t(STATUS_LABEL[w.lastStatus], { time: "" }).trim()}</span> : null}
                  </span>
                ),
              },
              { key: "edit", header: "", width: "80px", render: (w) => <button className={s.soft} type="button" onClick={() => show(w)} data-testid={`settings-webhooks-edit-${w.id}`}>{t("settingsWebhooks.edit")}</button> },
            ]}
          />
        )}
      </SectionCard>
    </div>
  );
}
