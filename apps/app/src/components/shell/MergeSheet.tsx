"use client";
import { useState } from "react";
import { useAct, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { Btn } from "@/components/dashboard/shared/primitives";
import { useRelatedCase } from "@/components/cases/useRelatedCase";
import { caseActions } from "@/features/cases/case-actions";
import { MERGE_NOTE_MAX, mayMerge } from "@/features/cases/links";
import type { ReducedCase } from "@/features/cases/reducer";
import { useT } from "@/i18n/client";
import { Frame } from "./Frame";
import base from "./InputSheet.module.css";
import styles from "./LoopSheets.module.css";

// ── Merge with another idea (Paper "Inbox · Merge dialog") ──

/** This idea joins another open one the desk can see: the AI's suggestion first, then a search; one note for both raisers. A merge is final. */
export function MergeSheet({ c }: { c: ReducedCase }) {
  const { S } = useWorkspace();
  const { me, role } = useViewer();
  const act = useAct();
  const { closeSheet, showToast } = useShell();
  const t = useT();
  const related = useRelatedCase();
  const [query, setQuery] = useState("");
  const [into, setInto] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const isManager = role === "manager";
  const can = caseActions(c, me, role, S, related.openable);
  const others = S.cases.filter((x) => x.id !== c.id && related.openable(x.id) && mayMerge(c, x, me, isManager));
  const suggested = can.maybeSame !== null ? others.find((x) => x.id === can.maybeSame) ?? null : null;
  const q = query.trim().toLowerCase();
  const found = q ? others.filter((x) => x.id !== suggested?.id && x.title.toLowerCase().includes(q)).slice(0, 6) : [];
  const row = (x: ReducedCase) => (
    <button key={x.id} type="button" className={base.option} data-on={into === x.id ? "true" : undefined} onClick={() => setInto(x.id)} data-testid="merge-option">
      <div className={base.optionLabel}>{x.title}</div>
      <div className={base.optionSub}>{[x.from, x.fromDept, x.assignee].filter(Boolean).join(" · ")}</div>
    </button>
  );
  const send = () => {
    if (!into) return;
    act.merge(c.id, into, note.trim() || undefined);
    closeSheet();
    showToast(t("loopCase.mergedDone"));
  };
  return (
    <Frame label={t("shell.mergeTitle")} sub={t("shell.mergeSub")}
      actions={<><Btn kind={into ? "accent" : "disabled"} onClick={send}>{into ? t("shell.mergeSend") : t("shell.mergePick")}</Btn><Btn fixed onClick={closeSheet}>{t("shell.cancel")}</Btn></>}>
      <input className={`nh-input ${styles.field}`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("shell.mergeFind")} aria-label={t("shell.mergeFind")} data-testid="merge-find" />
      {suggested && <><div className={base.textLabel}>{t("shell.mergeSuggested")}</div><div className={base.options}>{row(suggested)}</div></>}
      {found.length > 0 && <div className={base.options}>{found.map(row)}</div>}
      {q && found.length === 0 && <div className={styles.none}>{t("loopCase.pickNone")}</div>}
      <label className={base.textLabel} htmlFor="merge-note">{t("shell.mergeNote")}</label>
      <textarea id="merge-note" className={base.textarea} rows={2} value={note} maxLength={MERGE_NOTE_MAX} onChange={(e) => setNote(e.target.value)} />
      <div className={styles.none}>{t("shell.mergeFoot")}</div>
    </Frame>
  );
}
