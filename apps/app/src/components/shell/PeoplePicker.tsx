"use client";
import { useState } from "react";
import { useWorkspace } from "@/components/workspace/contexts";
import type { InviteSuggestion } from "@/features/cases/discussion";
import { useT } from "@/i18n/client";
import { PersonFace } from "@/components/ui/elements";
import base from "./InputSheet.module.css";
import styles from "./LoopSheets.module.css";

// Suggested people as toggles (with why each is suggested), then anyone else from the directory.
// People are user ids; the names are only what the rows show. Only a seat with a user can be asked.
export function PeoplePicker({ suggested, picked, onToggle, skip }: { suggested: InviteSuggestion[]; picked: string[]; onToggle: (userId: string) => void; skip: readonly (string | null)[] }) {
  const { seed } = useWorkspace();
  const t = useT();
  const [q, setQ] = useState("");
  const shown = new Set<string | null>([...suggested.map((s) => s.userId), ...skip]);
  const seats = [...seed.seats].sort((a, b) => a.sort - b.sort);
  const labelOf = (userId: string) => seats.find((s) => s.userId === userId)?.label ?? "";
  const extra = picked.filter((id) => !shown.has(id));
  const term = q.trim().toLowerCase();
  const roleOf = (n: string) => seed.people.find((p) => p.name === n)?.role ?? ""; // shown next to the name
  const seen = new Set<string>();
  const found = term ? seats.filter((s) => {
    if (!s.userId || shown.has(s.userId) || picked.includes(s.userId) || seen.has(s.userId)) return false;
    if (!(s.label.toLowerCase().includes(term) || roleOf(s.label).toLowerCase().includes(term))) return false;
    seen.add(s.userId);
    return true;
  }).slice(0, 6) : [];
  const person = (userId: string, name: string, note: string) => {
    const on = picked.includes(userId);
    return (
      <button key={userId} type="button" className={styles.person} data-on={on ? "true" : undefined} aria-pressed={on} onClick={() => onToggle(userId)}>
        <PersonFace name={name} size="sm" />
        <span className={styles.who}><span className={styles.name}>{name}</span><span className={styles.note}>{note}</span></span>
      </button>
    );
  };
  return (
    <>
      {suggested.length > 0 && <div className={base.textLabel}>{t("shell.loopSuggested")}</div>}
      <div className={styles.people}>
        {suggested.map((s) => person(s.userId, s.label, s.note))}
        {extra.map((id) => person(id, labelOf(id), roleOf(labelOf(id)) || t("shell.loopAddedByYou")))}
      </div>
      <div className={base.textLabel}>{t("shell.loopAddAnyone")}</div>
      <input className={`nh-input ${styles.search}`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("shell.loopSearchPlaceholder")} aria-label={t("shell.loopSearchPeople")} />
      {found.length > 0 && (
        <div className={styles.found}>
          {found.map((p) => (
            <button key={p.userId} type="button" className={styles.foundRow} onClick={() => { onToggle(p.userId as string); setQ(""); }}>
              <PersonFace name={p.label} size="sm" />
              <span className={styles.who}><span className={styles.name}>{p.label}</span><span className={styles.note}>{roleOf(p.label)}</span></span>
            </button>
          ))}
        </div>
      )}
      {term && found.length === 0 && <div className={styles.none}>{t("shell.loopNoMatch")}</div>}
    </>
  );
}
