"use client";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import s from "./Setup.module.css";

/** What a save refused, said once in red under the form. */
export function Refusal({ error }: { error: MessageKey | null }) {
  const t = useT();
  return error ? <p className={s.refusal} role="alert" data-testid="setup-error">{t(error)}</p> : null;
}
