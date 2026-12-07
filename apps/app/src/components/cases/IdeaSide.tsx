"use client";
// The column beside an idea (Paper "Progress · idea · Progress page", "KEEP · Inbox idea · steps open"): what the feed says about it - how many
// stand behind it, how many comments, the latest one and a box to add one - and its history, newest first, each version marked, with Compare
// opening the two versions side by side and Restore saving an older one as the next (Paper "Progress · idea · Compare versions"). Facts from
// the log and the reduced case; who may comment or revise is asked of the rights code.
import { useEffect, useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { initialsOf } from "@/components/dashboard/leader/IdeaParts";
import { actorOf } from "@/components/projects/parts";
import { useRelatedCase } from "@/components/cases/useRelatedCase";
import { approverName } from "@/features/approvals/approvers";
import { stepLabel } from "@/features/approvals/steps";
import { actorLabel } from "@/features/cases/actor-label";
import { diffWords, type DiffPart } from "@/features/cases/diff";
import type { CaseEvent } from "@/features/cases/events";
import { mayAppend } from "@/features/cases/permissions";
import type { ReducedCase, Version } from "@/features/cases/reducer";
import { affectedOn } from "@/features/cases/selectors";
import { timelineSentence, type TimelineFacts } from "@/features/cases/timeline";
import { useLocale, useT } from "@/i18n/client";
import { formatEuro } from "@/i18n/format";
import { avatarTone } from "@/lib/avatar";
import styles from "./IdeaSide.module.css";

export function IdeaSide({ c }: { c: ReducedCase }) {
  return (
    <>
      <FeedCard c={c} />
      <HistoryCard c={c} />
    </>
  );
}

/** `flat`: inside another card (the phone's Feed tab, Paper "Phone · Inbox idea"): no card of its own. */
export function FeedCard({ c, flat = false }: { c: ReducedCase; flat?: boolean }) {
  const ctx = useDemo();
  const { log, act, S } = ctx;
  const t = useT();
  const locale = useLocale();
  const [text, setText] = useState("");
  const backers = affectedOn(log, c.id);
  // The idea's own comments, not a step's chat (those stay with their step).
  const comments = log.events.filter((e) => e.target === c.id && e.type === "case.commented" && e.payload.stepId === undefined && (e.payload.text ?? "").trim() !== "");
  const last = comments[comments.length - 1];
  const may = mayAppend(actorOf(ctx), { type: "case.commented", target: c.id, payload: { text: "-" } }, S, locale).ok;
  const names = backers.map((b) => b.name);
  const who = names.length === 0 ? null : names.length <= 2 ? t("inbox.sideSupportTwo", { names: names.join(t("inbox.sideAnd")) }) : t("inbox.sideSupportMore", { names: names.slice(0, 2).join(", "), n: names.length - 2 });
  const post = () => { const s = text.trim(); if (!s) return; act.comment(c.id, s); setText(""); };
  return (
    <section className={styles.card} aria-label={t("inbox.sideFeedTitle")} data-testid="idea-feed-card" data-flat={flat || undefined}>
      <h2 className={styles.title}>{t("inbox.sideFeedTitle")}</h2>
      {/* Nobody behind it and nothing said yet: no two zeros, the field to say something is enough (DESIGN_RULES §9). */}
      {(backers.length > 0 || comments.length > 0) && <div className={styles.stats}>
        <div className={styles.stat}><span className={styles.statN}>{backers.length}</span><span className={styles.statL}>{t("inbox.sideSupporters", { n: backers.length })}</span></div>
        <div className={styles.stat}><span className={styles.statN}>{comments.length}</span><span className={styles.statL}>{t("inbox.sideComments", { n: comments.length })}</span></div>
      </div>}
      {who && <p className={styles.line}>{who}</p>}
      {last && <p className={styles.quote}>{actorLabel(last, ctx.tenant.actorLabels)}: “{last.payload.text}”</p>}
      {may && (
        <form className={styles.post} onSubmit={(e) => { e.preventDefault(); post(); }}>
          <input className={styles.input} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("inbox.sideAddComment")} aria-label={t("inbox.sideAddComment")} />
          <button type="submit" className={`nh-btn nh-btn-ghost ${styles.postBtn}`} disabled={!text.trim()}>{t("inbox.sidePost")}</button>
        </form>
      )}
    </section>
  );
}

/** Each version with the event that made it: raised is v1, every revision the next. */
function versionOf(c: ReducedCase): (e: CaseEvent) => number | null {
  const ids = c.history.filter((e) => e.type === "case.revised").map((e) => e.id);
  return (e) => (e.type === "case.raised" ? 1 : e.type === "case.revised" ? (ids.indexOf(e.id) >= 0 ? ids.indexOf(e.id) + 2 : null) : null);
}

export function HistoryCard({ c, flat = false }: { c: ReducedCase; flat?: boolean }) {
  const ctx = useDemo();
  const { S, f, me } = ctx;
  const t = useT();
  const related = useRelatedCase();
  const [compare, setCompare] = useState<number | null>(null);
  // What happened stays folded (DESIGN_RULES §9): the latest line shows, the rest opens with "All n".
  const [all, setAll] = useState(false);
  const approver: TimelineFacts["approver"] = (step) => (step.userId !== undefined ? approverName(S.seats, step.userId) : "") || stepLabel(step, S.approvals, S.approvals.roles).name;
  const facts: TimelineFacts = {
    labels: ctx.tenant.actorLabels,
    other: (id) => (id ? related.ofCase(id) : null),
    money: (eur) => formatEuro(ctx.locale, eur),
    approver,
    answeredStep: (runId, stepId) => {
      const step = [c.approvals, ...c.approvalRuns].find((r) => r !== null && r.runId === runId)?.steps.find((s) => s.id === stepId);
      return step ? approver(step) : "";
    },
  };
  const vOf = versionOf(c);
  const current = c.versions.length;
  const rows = [...c.history].reverse();
  // A case from the seed has no raise event: its first row is built from the case, so the history always starts with v1.
  const raisedRow = c.history.some((e) => e.type === "case.raised") ? null : { by: c.from, mine: me.userId !== null && c.fromUserId === me.userId, day: c.raisedDay };
  return (
    <section className={`${styles.card} ${styles.history}`} aria-label={t("inbox.sideHistoryTitle")} data-testid="idea-history" data-flat={flat || undefined}>
      <h2 className={`${styles.title} ${styles.historyTitle}`}>{t("inbox.sideHistoryTitle")}</h2>
      <ol className={styles.rows}>
        {rows.map((e, k) => {
          const label = actorLabel(e, ctx.tenant.actorLabels);
          const mine = me.userId !== null && e.actorUserId === me.userId;
          const sentence = timelineSentence(e, t, facts);
          const rest = sentence.startsWith(label) ? sentence.slice(label.length) : null;
          const v = vOf(e);
          return (
            <li key={e.id} className={styles.row} hidden={!all && k > 0} data-compare={v !== null && v > 1 && compare === v ? "true" : undefined}>
              <span className={styles.avatar} data-avatar={avatarTone(label)} aria-hidden="true">{initialsOf(label)}</span>
              <span className={styles.rowMain}>
                <span className={styles.rowText}>{rest !== null ? <><b>{mine ? t("inbox.sideYou") : label}</b>{rest}</> : sentence}</span>
                <span className={styles.rowWhen}>{f(e.day)}{v !== null ? " · " + (v === current ? t("inbox.sideVersionCurrent", { v }) : "v" + v) : ""}</span>
              </span>
              {v !== null && v > 1 && <button type="button" className={styles.compare} onClick={() => setCompare(v)} data-testid="idea-compare">{t("inbox.sideCompare")}</button>}
            </li>
          );
        })}
        {raisedRow && (
          <li className={styles.row} hidden={!all && rows.length > 0}>
            <span className={styles.avatar} data-avatar={avatarTone(raisedRow.by)} aria-hidden="true">{initialsOf(raisedRow.by)}</span>
            <span className={styles.rowMain}>
              <span className={styles.rowText}><b>{raisedRow.mine ? t("inbox.sideYou") : raisedRow.by}</b> {t("inbox.sideRaised")}</span>
              <span className={styles.rowWhen}>{f(raisedRow.day)} · {current === 1 ? t("inbox.sideVersionCurrent", { v: 1 }) : "v1"}</span>
            </span>
          </li>
        )}
      </ol>
      {!all && rows.length + (raisedRow ? 1 : 0) > 1 && (
        <button type="button" className={styles.compare} onClick={() => setAll(true)} data-testid="idea-history-all">{t("inbox.sideHistoryAll", { n: rows.length + (raisedRow ? 1 : 0) })}</button>
      )}
      {compare !== null && <CompareDialog c={c} from={compare - 1} onClose={() => setCompare(null)} />}
    </section>
  );
}

function CompareDialog({ c, from, onClose }: { c: ReducedCase; from: number; onClose: () => void }) {
  const ctx = useDemo();
  const { act, S, f, showToast } = ctx;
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
  const titles = diffWords(a.title, b.title), bodies = diffWords(a.body, b.body);
  const changed = [a.title !== b.title && t("inbox.sidePartTitle"), a.body !== b.body && t("inbox.sidePartText")].filter((x): x is string => typeof x === "string");
  // Restoring saves the older one as the next version; only who may revise the idea, and never the version that is already current.
  const mayRestore = left !== n && mayAppend(actorOf(ctx), { type: "case.revised", target: c.id, payload: { body: a.body } }, S, locale).ok;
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
