"use client";
import { useEffect, useState } from "react";
import { useAct, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { actorOf } from "@/components/workspace/viewer";
import { diffWords, type DiffPart } from "@/features/cases/diff";
import { mayAppend } from "@/features/cases/permissions";
import type { ReducedCase, Version } from "@/features/cases/reducer";
import { readableLines } from "@/features/ideas/prompts";
import { useLocale, useT } from "@/i18n/client";
import styles from "./IdeaSide.module.css";

/** Two versions of the idea side by side; Restore saves the older one as the next version. */
export function CompareDialog({ c, from, onClose }: { c: ReducedCase; from: number; onClose: () => void }) {
  const viewer = useViewer();
  const { S, f } = useWorkspace();
  const act = useAct();
  const { showToast } = useShell();
  const t = useT();
  const locale = useLocale();
  const n = c.versions.length;
  const [left, setLeft] = useState(Math.max(1, Math.min(from, n - 1)));
  const [right, setRight] = useState(n);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  const a = c.versions[left - 1], b = c.versions[right - 1];
  if (!a || !b) return null;
  const titles = diffWords(a.title, b.title), bodies = diffWords(readableLines(a.body), readableLines(b.body));
  const changed = [a.title !== b.title && t("inbox.sidePartTitle"), a.body !== b.body && t("inbox.sidePartText")].filter((x): x is string => typeof x === "string");
  // Restoring saves the older one as the next version; only who may revise the idea, and never the version that is already current.
  const mayRestore = left !== n && mayAppend(actorOf(viewer), { type: "case.revised", target: c.id, payload: { body: a.body } }, S, locale).ok;
  const pick = (v: Version) => t("inbox.sideVersionPick", { v: v.version, date: f(v.day), by: v.by });
  return (
    <div className={styles.back} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-label={t("inbox.sideCompareTitle")} data-testid="compare-dialog">
        <div className={styles.dHead}>
          <h2 className={styles.dTitle}>{t("inbox.sideCompareTitle")}</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label={t("common.close")}>×</button>
        </div>
        <div className={styles.picks}>
          <select className={styles.select} value={left} onChange={(e) => setLeft(Number(e.target.value))} aria-label={t("inbox.sideCompareLeft")}>
            {c.versions.map((v) => <option key={v.version} value={v.version}>{pick(v)}{v.version === n ? " · " + t("inbox.sideCurrent") : ""}</option>)}
          </select>
          <select className={styles.select} value={right} onChange={(e) => setRight(Number(e.target.value))} aria-label={t("inbox.sideCompareRight")}>
            {c.versions.map((v) => <option key={v.version} value={v.version}>{pick(v)}{v.version === n ? " · " + t("inbox.sideCurrent") : ""}</option>)}
          </select>
        </div>
        <p className={styles.summary}>{changed.length === 0 ? t("inbox.sideSameVersions") : t("inbox.sidePartsChanged", { parts: changed.join(t("inbox.sideAnd")) })}</p>
        {a.title !== b.title && <Part label={t("inbox.sidePartTitle")} before={titles.before} after={titles.after} />}
        <Part label={t("inbox.sidePartText")} before={bodies.before} after={bodies.after} />
        <div className={styles.dFoot}>
          <span className={styles.note}>{mayRestore ? t("inbox.sideRestoreNote", { v: left, next: n + 1 }) : ""}</span>
          <button type="button" className="nh-btn nh-btn-ghost" onClick={onClose}>{t("common.cancel")}</button>
          {mayRestore && (
            <button type="button" className="nh-btn nh-btn-primary" data-testid="compare-restore"
              onClick={() => { act.revise(c.id, a.body, a.title); showToast(t("inbox.sideRestored", { v: left, next: n + 1 })); onClose(); }}>
              {t("inbox.sideRestore", { next: n + 1 })}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Part({ label, before, after }: { label: string; before: DiffPart[]; after: DiffPart[] }) {
  const show = (parts: DiffPart[]) => parts.map((p, i) => (p.kind === "gone" ? <s key={i}>{p.text}</s> : p.kind === "new" ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>));
  return (
    <div className={styles.part}>
      <span className={styles.partLabel}>{label}</span>
      <div className={styles.sides}>
        <div className={styles.side}>{show(before)}</div>
        <div className={styles.side}>{show(after)}</div>
      </div>
    </div>
  );
}
