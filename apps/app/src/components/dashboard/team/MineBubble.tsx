"use client";
import s from "./Overview.module.css";
import { DeliveryLine } from "./ChannelPicker";
import type { Delivery } from "@/features/notify/delivery";

// The viewer's own message in a conversation (OverviewChats): the text and when, or how far it got by Teams or mail -
// unless the writer chose to leave a failed one in NextUp only.
export function MineBubble({ text, when, d, onRetry, onDismiss }: { text: React.ReactNode; when: string; d: Delivery | undefined; onRetry: () => void; onDismiss: () => void }) {
  return (
    <div className={s.div83}><div className={s.text4}>{text}</div>
      <span className={s.when3}>{d
        ? <DeliveryLine when={when} d={d} onRetry={onRetry} onDismiss={onDismiss} />
        : when}</span>
    </div>
  );
}
