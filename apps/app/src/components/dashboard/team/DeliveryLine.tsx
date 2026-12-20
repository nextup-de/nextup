"use client";
import { useT } from "@/i18n/client";
import type { Delivery } from "@/features/notify/delivery";
import s from "./ChannelPicker.module.css";

/** One line under a message the writer also sent by Teams or mail (Paper "Messages · interactions" 6): where it went and how far it got. */
export function DeliveryLine({ when, d, onRetry, onDismiss }: { when: string; d: Delivery; onRetry: () => void; onDismiss: () => void }) {
  const t = useT();
  const where = t(d.channel === "teams" ? "team.viaTeamsShort" : "team.viaMail");
  if (d.state === "failed") {
    return (
      <span className={s.delivery} data-testid="message-delivery">
        <span className={s.failed}>{t("team.deliveryFailed", { via: where })}</span>
        {d.retry && <button type="button" className={s.link} onClick={onRetry}>{t("team.deliveryRetry")}</button>}
        <button type="button" className={s.link} onClick={onDismiss}>{t("team.deliveryKeep")}</button>
      </span>
    );
  }
  const said = d.state === "sending" ? t("team.deliverySending", { via: where }) : t("team.deliverySent", { via: where }) + (d.read ? " · " + t("team.deliveryRead") : "");
  return <span className={s.delivery} data-testid="message-delivery">{d.state === "sending" ? said : when + " · " + said}</span>;
}
