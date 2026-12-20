"use client";
// State of the webhooks settings: the open drawer, the delete / drop-old question, the shown-once secret, the
// error and the note, and the save handler. Every change calls an action from server/actions/settings/webhooks.ts.
import { useState, useTransition, type FormEvent } from "react";
import type { MessageKey } from "@/i18n";
import { createWebhookAction, updateWebhookAction, type WebhookResult } from "@/server/actions/settings/webhooks";
import type { WebhookView } from "./Webhooks";

export type WebhooksState = ReturnType<typeof useWebhooks>;

export function useWebhooks(slug: string) {
  const [open, setOpen] = useState<WebhookView | "new" | null>(null);
  const [confirm, setConfirm] = useState<"delete" | "dropOld" | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [note, setNote] = useState<MessageKey | null>(null);
  const [pending, start] = useTransition();

  const run = (call: () => Promise<WebhookResult>, after?: (r: Extract<WebhookResult, { ok: true }>) => void, ok?: MessageKey) =>
    start(async () => {
      const r = await call();
      setError(r.ok ? null : r.error);
      setNote(r.ok ? (ok ?? null) : null);
      if (r.ok) after?.(r);
    });

  const show = (w: WebhookView | "new") => { setError(null); setNote(null); setConfirm(null); setSecret(null); setOpen(w); };
  const editing = open && open !== "new" ? open : null;

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const input = { url: String(f.get("url") ?? ""), events: f.getAll("events").map(String), on: f.get("on") === "on" };
    if (editing) run(() => updateWebhookAction(slug, { id: editing.id, ...input }), () => setOpen(null), "settingsWebhooks.saved");
    else run(() => createWebhookAction(slug, input), (r) => { setSecret(r.data.secret ?? null); setOpen(null); }, "settingsWebhooks.saved");
  };

  return { open, setOpen, confirm, setConfirm, secret, setSecret, error, note, pending, run, show, editing, submit };
}
