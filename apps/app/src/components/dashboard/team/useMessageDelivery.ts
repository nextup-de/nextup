"use client";
// The dashboard's message platforms (DashboardView): whether Teams is on for the company, and how far the viewer's
// messages sent by Teams or mail got, for the chats beside an open idea.
import { useEffect, useState } from "react";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { companyTeamsOnAction } from "@/server/actions/settings/notifications";
import { messageDeliveryAction, retryMessageAction } from "@/server/actions/message-delivery";
import type { Delivery } from "@/features/notify/delivery";

export function useMessageDelivery() {
  const { log, tenant } = useWorkspace();
  const { me } = useViewer();
  // Teams connected for the company: the message platform button may offer it (Paper "Messages · interactions" 3). Asked once per company.
  const [teamsOn, setTeamsOn] = useState(false);
  // How far my messages sent by Teams or mail got (Paper "Messages · interactions" 6): asked for the open idea, again while one is still sending.
  const [delivery, setDelivery] = useState<{ key: string; of: Record<string, Delivery> }>({ key: "", of: {} });
  const [deliveryTick, setDeliveryTick] = useState(0);
  // My messages that also went by Teams or mail, newest 50: their ids, as one key.
  const sentKey = me.userId === null ? "" : log.events
    .filter((e) => (e.type === "case.commented" || e.type === "case.answered") && e.actorUserId === me.userId && (e.payload.sendVia === "teams" || e.payload.sendVia === "mail"))
    .slice(-50).map((e) => e.id).join(",");
  useEffect(() => {
    if (!sentKey) return;
    let live = true;
    messageDeliveryAction(tenant.slug, sentKey.split(",")).then((of) => { if (live) setDelivery({ key: sentKey, of }); }, () => undefined);
    return () => { live = false; };
  }, [sentKey, tenant.slug, deliveryTick]);
  useEffect(() => {
    if (!Object.values(delivery.of).some((d) => d.state === "sending")) return;
    const id = setTimeout(() => setDeliveryTick((n) => n + 1), 15_000);
    return () => clearTimeout(id);
  }, [delivery]);
  useEffect(() => {
    let live = true;
    companyTeamsOnAction(tenant.slug).then((on) => { if (live) setTeamsOn(on); }, () => undefined);
    return () => { live = false; };
  }, [tenant.slug]);
  const shown = delivery.key === sentKey ? { of: delivery.of, onRetry: (id: string) => { retryMessageAction(tenant.slug, id).then(() => setDeliveryTick((n) => n + 1), () => undefined); } } : undefined;
  return { teamsOn, delivery: shown };
}

export type MessageDelivery = ReturnType<typeof useMessageDelivery>;
