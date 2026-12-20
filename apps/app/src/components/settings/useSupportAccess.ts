"use client";
// State of the support access settings: the grant / extend dialog, the End-now question, the error, the notice
// and the code shown once, with the actions from server/actions/settings/support.ts.
import { useState, useTransition, type FormEvent } from "react";
import { useFormat, useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { endSupportAction, extendSupportAction, grantSupportAction } from "@/server/actions/settings/support";

export type SupportState = ReturnType<typeof useSupportAccess>;

export function useSupportAccess(slug: string) {
  const t = useT();
  const f = useFormat();
  const [dialog, setDialog] = useState<"grant" | "extend" | null>(null);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const time = (iso: string) => f.date(iso, "dateTime");

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const hours = Number(form.get("hours"));
    const reason = String(form.get("reason") ?? "");
    const kind = dialog;
    start(async () => {
      if (kind === "grant") {
        const r = await grantSupportAction(slug, { hours, reason });
        if (!r.ok) return setError(r.error);
        setCode(r.data.code);
        setNotice(t("settingsSupport.toastGranted", { time: time(r.data.until) }));
      } else {
        const r = await extendSupportAction(slug, { hours });
        if (!r.ok) return setError(r.error);
        setNotice(t("settingsSupport.toastExtended", { time: time(r.data.until) }));
      }
      setError(null);
      setDialog(null);
    });
  };
  const endNow = () =>
    start(async () => {
      const r = await endSupportAction(slug);
      setEnding(false);
      if (!r.ok) return setError(r.error);
      setError(null);
      setNotice(t("settingsSupport.toastEnded"));
    });

  return { dialog, setDialog, ending, setEnding, error, setError, notice, setNotice, code, setCode, pending, time, submit, endNow };
}
