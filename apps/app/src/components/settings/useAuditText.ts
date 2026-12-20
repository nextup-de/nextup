"use client";
// The words of one audit row in the reader's language: who did it, what, to what, and a changed value.
// Nothing here ranks, sorts or counts by person (GDP D2).
import { actionLabelKey, actorLabelKey, personName, targetLabel, valueText } from "@/features/audit/view";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import type { AuditPageData, AuditRowData } from "@/server/actions/settings/audit";

export const auditKey = (k: string) => `settingsAudit.${k}` as MessageKey;
const SECRET = ["set", "replaced", "removed"];

export type AuditText = ReturnType<typeof useAuditText>;

export function useAuditText(names: AuditPageData["names"]) {
  const t = useT();
  const key = auditKey;
  const actorName = (r: AuditRowData): string | null => (r.actorUserId ? personName(r.actorUserId, names) ?? t(key("deletedPerson")) : null);
  const actor = (r: AuditRowData): string => {
    const kind = t(key(actorLabelKey(r)));
    const name = actorName(r);
    return name ? `${name} · ${kind}` : kind;
  };
  const action = (r: AuditRowData): string => {
    const k = actionLabelKey(r.action);
    return k ? t(key(k)) : r.action;
  };
  const target = (r: AuditRowData): string => {
    const l = targetLabel(r, names);
    if (l.kind === "none") return t(key("noTarget"));
    if (l.kind === "deletedPerson") return t(key("deletedPerson"));
    if (l.kind === "person") return l.name;
    return `${l.targetKind} ${l.id}`.trim();
  };
  // A secret field is written as set / replaced / removed (D5); show it in the reader's language.
  const value = (before: unknown, after: unknown, which: "before" | "after"): string => {
    const v = which === "before" ? before : after;
    if (which === "after" && before === null && typeof v === "string" && SECRET.includes(v)) return t(key(`secret_${v}`));
    return valueText(v);
  };
  return { actorName, actor, action, target, value };
}
