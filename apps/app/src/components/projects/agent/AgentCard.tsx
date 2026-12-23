"use client";
// One suggestion that waits for the person (AgentTab): accept it, edit then accept, or dismiss it with a reason.
import { useState } from "react";
import { useWorkspace } from "@/components/workspace/contexts";
import { Pill } from "@/components/dashboard/shared/primitives";
import { DISMISS_WHY_MAX, NUDGE_MAX, REPORT_MAX, STEP_TITLE_MAX } from "@/features/agent/limits";
import type { OpenCard } from "@/features/agent/view";
import type { AgentSuggestionKind } from "@/features/agent/types";
import { useT } from "@/i18n/client";
import { acceptSuggestionAction, dismissSuggestionAction } from "@/server/actions/agent";
import styles from "./Agent.module.css";

export const KIND = { unblock: "projectAgent.kindUnblock", report: "projectAgent.kindReport", plan: "projectAgent.kindPlan" } as const;
const RIDE = { quiet: "projectAgent.rideQuiet", stalled: "projectAgent.rideStalled", late: "projectAgent.rideLate", blocked: "projectAgent.rideBlocked" } as const;
const MAX: Record<AgentSuggestionKind, number> = { unblock: NUDGE_MAX, report: REPORT_MAX, plan: STEP_TITLE_MAX };

/** What a card sends when the person has not edited it: the draft, or for a Plan the proposed step's title. */
const draftOf = (c: OpenCard): string => (typeof c.text === "string" ? "" : c.kind === "plan" ? c.text.step?.title ?? "" : c.text.draft);

type Run = (go: () => Promise<{ ok: boolean; error?: string }>) => void;

export function AgentCard({ c, busy, run, slug }: { c: OpenCard; busy: boolean; run: Run; slug: string }) {
  const t = useT();
  const { f } = useWorkspace();
  const [mode, setMode] = useState<"view" | "edit" | "dismiss">("view");
  const [text, setText] = useState(() => draftOf(c));
  const [why, setWhy] = useState("");
  const words = typeof c.text === "string" ? null : c.text;
  const step = words?.step ?? null;
  const ok = text.trim().length > 0 && text.trim().length <= MAX[c.kind];
  return (
    <article className={styles.card} aria-label={words?.title ?? t(KIND[c.kind])} data-testid="agent-card" data-kind={c.kind}>
      <div className={styles.head}>
        <span className={styles.kind}>{t(KIND[c.kind])}</span>
        <Pill tone="soft">{t("projectAgent.aiLabel")}</Pill>
      </div>
      {c.text === "removed" && <p className={styles.hint}>{t("projectAgent.removedText")}</p>}
      {c.text === "loading" && <p className={styles.hint} role="status">…</p>}
      {words && (
        <>
          <h3 className={styles.cardTitle}>{words.title}</h3>
          {c.ride && <p className={styles.meta}>{t(RIDE[c.ride.kind], { date: f(c.ride.day) })}</p>}
          {c.stepTitle && <p className={styles.meta}>{t("projectAgent.forStep", { step: c.stepTitle })}</p>}
          {words.why && <p className={styles.why}>{words.why}</p>}
          {c.kind !== "plan" && words.draft && (
            <>
              <span className={styles.draftLabel}>{t("projectAgent.draftLabel")}</span>
              <p className={styles.draft}>{words.draft}</p>
            </>
          )}
          {c.kind === "plan" && step && <p className={styles.draft}>{t("projectAgent.planStepLine", { title: step.title, role: step.role, days: step.dueInDays })}</p>}
        </>
      )}
      <p className={styles.meta}>{t("projectAgent.waitsUntil", { date: f(c.expiresDay) })}</p>

      {c.canAnswer && words && mode === "view" && (
        <span className={styles.row}>
          <button type="button" className="nh-btn nh-btn-primary nh-btn-sm" disabled={busy} onClick={() => run(() => acceptSuggestionAction(slug, c.id))}>{t("projectAgent.accept")}</button>
          <button type="button" className="nh-btn nh-btn-sm" disabled={busy} onClick={() => setMode("edit")}>{t("projectAgent.edit")}</button>
          <button type="button" className="nh-btn nh-btn-sm" disabled={busy} onClick={() => setMode("dismiss")}>{t("projectAgent.dismiss")}</button>
        </span>
      )}
      {c.canAnswer && !words && c.text === "removed" && (
        <span className={styles.row}>
          <button type="button" className="nh-btn nh-btn-sm" disabled={busy} onClick={() => run(() => dismissSuggestionAction(slug, c.id))}>{t("projectAgent.dismiss")}</button>
        </span>
      )}
      {mode === "edit" && (
        <form className={styles.form} onSubmit={(e) => { e.preventDefault(); if (ok) run(() => acceptSuggestionAction(slug, c.id, text.trim())); }}>
          <label className={styles.form}>
            <span className={styles.label}>{t("projectAgent.editLabel")}</span>
            <textarea className={`nh-input nh-textarea ${styles.textarea}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX[c.kind]} rows={c.kind === "plan" ? 2 : 6} />
          </label>
          <span className={styles.row}>
            <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={busy || !ok}>{t("projectAgent.acceptSend")}</button>
            <button type="button" className="nh-btn nh-btn-sm" onClick={() => { setMode("view"); setText(draftOf(c)); }}>{t("projectAgent.editCancel")}</button>
          </span>
        </form>
      )}
      {mode === "dismiss" && (
        <form className={styles.form} onSubmit={(e) => { e.preventDefault(); run(() => dismissSuggestionAction(slug, c.id, why.trim() || undefined)); }}>
          <label className={styles.form}>
            <span className={styles.label}>{t("projectAgent.dismissWhy")}</span>
            <input className={`nh-input ${styles.input}`} value={why} onChange={(e) => setWhy(e.target.value)} maxLength={DISMISS_WHY_MAX} />
          </label>
          <span className={styles.row}>
            <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={busy}>{t("projectAgent.dismissSend")}</button>
            <button type="button" className="nh-btn nh-btn-sm" onClick={() => setMode("view")}>{t("projectAgent.editCancel")}</button>
          </span>
        </form>
      )}
    </article>
  );
}
