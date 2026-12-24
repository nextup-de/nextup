"use client";
import { useState } from "react";
import type { BackFrom } from "@/features/cases/back";
import { readableLines } from "@/features/ideas/prompts";
import { useT } from "@/i18n/client";
import { avatarTone } from "@/lib/avatar";
import { faceInitials } from "@/lib/utils/format";
import styles from "./IdeaSteps.module.css";

/** "Back from …" (Paper "KEEP · Inbox idea · sent again, changed"): what the raiser wrote and which parts changed, the change itself one click away. */
export function IdeaStepsBack({ b, f }: { b: BackFrom; f: (day: number) => string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const parts = [b.changed.title && t("inbox.backTitle"), b.changed.body && t("inbox.backText")].filter((p): p is string => typeof p === "string");
  return (
    <div className={styles.back} data-testid="idea-back">
      <div className={styles.backHead}>
        <span className={styles.backWho}>{t("inbox.backFrom", { name: b.by })}</span>
        <span className={styles.backWhen}>{f(b.day)} · v{b.now.version}</span>
      </div>
      <div className={styles.backBody}>
        <span className={styles.backAvatar} data-avatar={avatarTone(b.by)} aria-hidden="true">{faceInitials(b.by)}</span>
        <div className={styles.backMain}>
          <p className={styles.backText}>{b.text ?? t("inbox.backResent")}</p>
          {parts.length > 0 && (
            <div className={styles.backChanged}>
              <span className={styles.backLabel}>{t("inbox.backChanged")}</span>
              {parts.map((p) => <span key={p} className={styles.backChip}>{p}</span>)}
              <button type="button" className={styles.backSee} aria-expanded={open} onClick={() => setOpen(!open)} data-testid="idea-back-see">{open ? t("inbox.backHide") : t("inbox.backSee")}</button>
            </div>
          )}
          {open && <BackDiff b={b} />}
        </div>
      </div>
    </div>
  );
}

/** The idea before and after, side by side: its text, and its title when that changed. */
export function BackDiff({ b }: { b: BackFrom }) {
  const t = useT();
  if (!b.before) return null;
  const sides = [
    { v: b.before, label: t("inbox.backBefore", { n: b.before.version }), old: true },
    { v: b.now, label: t("inbox.backNow", { n: b.now.version }), old: false },
  ];
  return (
    <div className={styles.backDiff}>
      {sides.map(({ v, label, old }) => (
        <div key={v.version} className={old ? styles.backOld : undefined}>
          <span className={styles.backLabel}>{label}</span>
          {b.changed.title && <strong>{v.title}</strong>}
          <p>{readableLines(v.body)}</p>
        </div>
      ))}
    </div>
  );
}
