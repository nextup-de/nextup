"use client";
// Who did an audit entry. A person's face goes with their name; a service or the system has none.
import { PersonFace } from "@/components/ui/elements";
import type { AuditRowData } from "@/server/actions/settings/audit";
import type { AuditText } from "./useAuditText";
import styles from "./AuditLog.module.css";

export function AuditActor({ text, row: r }: { text: AuditText; row: AuditRowData }) {
  const name = text.actorName(r);
  return name ? (
    <span className={styles.person}><PersonFace name={name} size="sm" />{text.actor(r)}</span>
  ) : text.actor(r);
}
