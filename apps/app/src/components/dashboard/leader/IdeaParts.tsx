"use client";
// The pieces an opened item is built from (IdeaDetail): citations, the person card, the reasoning blocks, the scores,
// what the AI found, the moves for "Your move" and the feed. Props in, JSX out.
import { useState } from "react";
import Link from "next/link";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { personHref } from "@/features/people/links";
import { type BadgeTone, type IdeaBrief, type Numbered, type NumberedBlock, type Person, tagTone } from "@/features/ideas/brief";
import styles from "./IdeaDetail.module.css";
import { avatarTone } from "@/lib/avatar";
import { DeptChip } from "@/components/ui/elements";
import { sortMoves, type Moves } from "@/components/inbox/YourMove";
import { useT } from "@/i18n/client";
import type { T } from "@/i18n";
import type { ReducedCase, State } from "@/features/cases/reducer";
import { missingRuleApprovals } from "@/features/cases/rule-steps";
import { yesBlockedBy } from "@/features/cases/steps";

export type IdeaHeader = { id: string; kind: "idea" | "case"; title: string; badge: string; tone: BadgeTone; raised: string };
export type FeedEntry = { name: string; role: string; text: string; when: string; mine: boolean; person: Person | null }; // person: their card, when they are on the org chart

export type IdeaProps = {
  idea: IdeaHeader;
  brief: IdeaBrief;
  status: StatusNote | null; // what is already in motion: a question asked, a discussion round
  advice?: string | null; // one line: the recommended move and why, in a few words
  feed: FeedEntry[];
  onDecide: (key: string) => void; // a key of brief.actions
  onComment?: (text: string) => void; // comments are live (cases); absent = the box says "coming soon"
  onClose: () => void;
  /** The desk's moves on a new idea (stepsDeskMoves), in place of the ones its brief gives; `wait` says why Set up project waits. */
  moves?: Moves;
  wait?: string | null;
};
/** `quote`: what the raiser answered, `changed`: the version they revised it to. Both stand in "Your move". */
export type StatusNote = { label: string; lines: string[]; quote?: string | null; changed?: string | null };

export const initialsOf = (name: string) => name.startsWith("Anonymous") ? "?" : name.split(/[\s.]+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

export function Sparkle({ size = 11 }: { size?: number }) {
  return <svg className={styles.sparkle} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" fill="currentColor" /></svg>;
}
export function Chevron({ back = false }: { back?: boolean }) {
  return <svg width="8" height="12" viewBox="0 0 8 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={back ? "M6 1L1 6l5 5" : "M2 1l5 5-5 5"} /></svg>;
}

// Superscript citation numbers pointing at a sources list.
export function Cites({ ns, to }: { ns: number[]; to: string }) {
  if (!ns.length) return null;
  return <>{ns.map((n) => <a key={n} href={"#" + to} className={styles.cite}>{n}</a>)}</>;
}

// The small profile: who, where, how to reach them. The profile page does not exist yet, so the
// button says so instead of going nowhere.
export function PersonCard({ p, why, userId }: { p: Person; why?: string | null; userId?: string | null }) {
  const { href, tenant } = useDemo();
  const profile = userId ? personHref(tenant, userId) : null;
  const t = useT();
  if (p.anonymous) return (
    <>
      <div className={styles.popHead}>
        <span className={styles.popAvatar}>?</span>
        <span className={styles.popWho}><span className={styles.popName}>{p.name}</span><span className={styles.popRole}>{p.dept}</span></span>
      </div>
      <span className={styles.small}>{t("leader.anonymousNote")}</span>
    </>
  );
  return (
    <>
      <div className={styles.popHead}>
        <span className={styles.popAvatar} data-avatar={avatarTone(p.name)}>{initialsOf(p.name)}</span>
        <span className={styles.popWho}><span className={styles.popName}>{p.name}</span><span className={styles.popRole}>{p.role}</span></span>
      </div>
      <dl className={styles.popGrid}>
        {p.dept ? <><dt>{t("leader.department")}</dt><dd><DeptChip name={p.dept} /></dd></> : null}
        {p.location ? <><dt>{t("leader.location")}</dt><dd>{p.location}</dd></> : null}
        <dt>{t("leader.email")}</dt><dd><a className={styles.mail} href={"mailto:" + p.email}>{p.email}</a></dd>
      </dl>
      {why && <div className={styles.aiWhy}><Sparkle /><span>{why}</span></div>}
      {profile && <Link className={styles.profileBtn} href={href(profile)}>
        {t("leader.viewProfile")}<Chevron />
      </Link>}
    </>
  );
}

export function Blocks({ blocks, srcId }: { blocks: NumberedBlock[]; srcId: string }) {
  const t = useT();
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case "text":
            return <div key={i} className={styles.section}><span className={styles.label}>{b.h}</span><p className={styles.para}>{b.p}<Cites ns={b.cites} to={srcId} /></p></div>;
          case "facts":
            return <dl key={i} className={styles.panel}>{b.items.map((f) => <PanelRow key={f.k} k={f.k}>{f.v}<Cites ns={f.cites} to={srcId} /></PanelRow>)}</dl>;
          case "steps":
            return <dl key={i} className={styles.panel}>{b.items.map((s) => <PanelRow key={s.label} k={s.dur}>{s.label}<span className={styles.owner}> · {s.owner}</span><Cites ns={s.cites} to={srcId} /></PanelRow>)}</dl>;
          case "compare":
            return (
              <div key={i} className={`${styles.panel} ${styles.bars}`}>
                <span className={styles.panelSub}>{b.title}<Cites ns={b.cites} to={srcId} /></span>
                {b.rows.map((r) => <Bar key={r.label} label={r.label} pct={r.pct} display={r.display} wide />)}
              </div>
            );
          case "quote":
            return (
              <div key={i} className={styles.section}>
                <span className={styles.label}>{b.h}</span>
                <p className={`${styles.para} ${styles.quote}`}>“{b.q}”<Cites ns={b.cites} to={srcId} /></p>
                <div className={styles.quoteBy}><span className={styles.chip}><span className={styles.chipAvatar} data-avatar={avatarTone(b.who)}>{initialsOf(b.who)}</span>{b.who}</span><span className={styles.small}>{b.role}</span></div>
              </div>
            );
          case "split":
            return (
              <div key={i} className={`${styles.section} ${styles.split}`}>
                <div><span className={styles.label}>{t("leader.pullingUp")}</span>{b.ups.map((u) => <p key={u.t} className={styles.para}>{u.t}<Cites ns={u.cites} to={srcId} /></p>)}</div>
                <div><span className={styles.label}>{t("leader.holdingBack")}</span>{b.downs.map((u) => <p key={u.t} className={styles.para}>{u.t}<Cites ns={u.cites} to={srcId} /></p>)}</div>
              </div>
            );
        }
      })}
    </>
  );
}

export function PanelRow({ k, children }: { k: string; children: React.ReactNode }) {
  return <><dt className={styles.panelSub}>{k}</dt><dd className={styles.panelFg}>{children}</dd></>;
}
export function Bar({ label, pct, display, wide = false }: { label: string; pct: number; display: string; wide?: boolean }) {
  return (
    <div className={styles.barRow} data-wide={wide ? "true" : undefined}>
      <span className={styles.panelFg}>{label}</span>
      <span className={styles.track}><span className={styles.fill} style={{ width: pct + "%" }} /></span>
      <span className={`${styles.panelFg} ${styles.barVal}`}>{display}</span>
    </div>
  );
}
// Attachments as one grouped list: type, name, size.
export function FileRows({ files }: { files: IdeaBrief["files"] }) {
  return (
    <ul className={styles.group}>
      {files.map((f) => (
        <li key={f.name} className={styles.gRow} title={f.name}>
          <span className={styles.srcTag} data-tone={tagTone(f.ext)}>{f.ext}</span>
          <span className={`${styles.gMain} ${styles.gLine}`}><span className={styles.gTitle}>{f.short}</span></span>
          <span className={styles.gEnd}>{f.size}</span>
        </li>
      ))}
    </ul>
  );
}

// The numbered sources, tucked into one row - a peek at the file types and the count - that opens
// into a compact list; a citation link opens it too (the target sits inside).
export function Sources({ id, list }: { id: string; list: Numbered[] }) {
  const t = useT();
  return (
    <details className={`${styles.section} ${styles.srcFold}`}>
      <summary className={styles.srcSummary}>
        <span className={styles.label}>{t("leader.sources")}</span>
        <span className={styles.srcPeek} aria-hidden="true">{list.slice(0, 5).map((s) => <span key={s.n} className={styles.srcDot} data-tone={tagTone(s.ext)}>{s.ext.slice(0, 1)}</span>)}</span>
        {list.length > 0 && <span className={styles.count}>{list.length}</span>}
        <span className={styles.srcChevron}><Chevron /></span>
      </summary>
      <ol className={styles.srcList} id={id}>
        {list.map((s) => (
          <li key={s.n} className={styles.srcRow}>
            <span className={styles.fileN}>{s.n}</span>
            <span className={styles.srcTag} data-tone={tagTone(s.ext)}>{s.ext}</span>
            <span className={styles.fileText}><span className={styles.fileName}>{s.name}</span><span className={styles.fileMeta}>{s.where}</span></span>
          </li>
        ))}
      </ol>
    </details>
  );
}

// The five scores, one row each: the number on a bar, the row opens its reasoning and sources.
export function ScoreRows({ scores, srcId }: { scores: IdeaBrief["scores"]; srcId: string }) {
  const t = useT();
  return (
    <ul className={styles.scoreList} aria-label={t("leader.scores")}>
      {scores.map((s, i) => (
        <li key={s.label}>
          <details className={styles.scoreRow}>
            <summary className={styles.scoreSum} aria-label={t("leader.scoreAria", { label: s.label, value: s.value })}>
              <span className={styles.panelFg}>{s.label}</span>
              <span className={styles.track}><span className={styles.fill} style={{ width: s.value + "%" }} /></span>
              <span className={`${styles.panelFg} ${styles.barVal}`}>{s.value}</span>
            </summary>
            <div className={styles.scoreBody}>
              <p className={styles.para}>{s.note}</p>
              <Blocks blocks={s.blocks} srcId={srcId + "-" + i} />
              <Sources id={srcId + "-" + i} list={s.sources} />
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}

// What the AI found, in a fixed order: the finding and its numbers (and `children`: the scores), the timeline, then
// what to follow up on (questions, similar ideas, reviewers), the pattern, and the sources folded.
// Every list is the same grouped list; sections are set apart by space, not lines.
export function AiBrief({ brief, srcId, children }: { brief: IdeaBrief; srcId: string; children?: React.ReactNode }) {
  const t = useT();
  const questions = brief.lead ? brief.questions.slice(0, 2) : brief.questions;
  return (
    <div className={styles.found}>
      <div className={styles.foundBody}>
        <p className={styles.leadPara}>{brief.summary}<Cites ns={brief.cites.summary} to={srcId} /></p>
        {brief.lead && <p className={styles.para}>{brief.lead}<Cites ns={brief.cites.lead} to={srcId} /></p>}
      </div>
      {children}
      {brief.bars && (
        <div className={`${styles.panel} ${styles.bars}`}>
          <span className={styles.panelSub}>{brief.bars.title}</span>
          {brief.bars.rows.map((r) => <Bar key={r.label} label={r.label} pct={r.pct} display={r.display} />)}
          <span className={`${styles.panelSub} ${styles.barNote}`}>{brief.bars.note}<Cites ns={brief.cites.bars} to={srcId} /></span>
        </div>
      )}
      {brief.after && <p className={styles.para}>{brief.after}<Cites ns={brief.cites.after} to={srcId} /></p>}
      {/* The recommended move and why are the advice line above the folds and the filled button in "Your move": not repeated here. */}
      {brief.timeline && (
        <div className={styles.section}>
          <span className={styles.label}>{brief.timeline.title}</span>
          <div className={styles.timeline}>
            {brief.timeline.steps.map((t, i) => (
              <div key={i} className={styles.step}><span className={styles.stepBar} data-now={t.now ? "true" : undefined} /><span className={styles.stepWhen}>{t.when}</span><span className={styles.stepWhat}>{t.what}</span></div>
            ))}
          </div>
        </div>
      )}
      {questions.length > 0 && (
        <div className={styles.section}>
          <span className={styles.label}>{t("leader.worthAsking", { name: brief.author.name })}</span>
          <ol className={styles.group}>
            {questions.map((q, i) => <li key={i} className={styles.gRow}><span className={styles.gNum}>{i + 1}</span><span className={`${styles.gMain} ${styles.gText}`}>{q}</span></li>)}
          </ol>
        </div>
      )}
      {brief.similar.length > 0 && (
        <div className={styles.section}>
          <span className={styles.label}>{t("leader.similarIdeas")}</span>
          <ul className={styles.group}>
            {brief.similar.map((m) => (
              <li key={m.title} className={styles.gRow}>
                <span className={styles.gMain}>
                  <span className={styles.gTitle}>{m.title}</span>
                  <span className={styles.gSub}>{m.where}</span>
                  {m.note && <span className={styles.gSub}>{m.note}<Cites ns={brief.cites.similar} to={srcId} /></span>}
                </span>
                <span className={styles.gEnd}>
                  <span className={styles.status}>{m.status}</span>
                  {m.match != null && <span>{t("leader.matchPct", { pct: m.match })}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {brief.routing.length > 0 && (
        <div className={styles.section}>
          <span className={styles.label}>{t("leader.suggestedReviewers")}</span>
          <ul className={styles.group}>
            {brief.routing.map((r) => (
              <li key={r.name} className={styles.gRow}>
                <span className={styles.chipAvatar} data-avatar={avatarTone(r.name)}>{initialsOf(r.name)}</span>
                <span className={styles.gMain}>
                  <span className={styles.gTitle}>{r.name}<span className={styles.gRole}> · {r.role}</span></span>
                  <span className={styles.gSub}>{r.why}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <dl className={styles.panel}>
        <PanelRow k={t("leader.pattern")}>{brief.pattern}<Cites ns={brief.cites.pattern} to={srcId} /></PanelRow>
        {brief.categories.length > 0 && <PanelRow k={t("leader.categorisedAs")}>{brief.categories.join(" · ")}</PanelRow>}
      </dl>
      <Sources id={srcId} list={brief.sources} />
    </div>
  );
}

// The moves of an opened item for "Your move": only the live ones (a decision that needs an event that does not exist yet
// is not drawn), the one the brief recommends filled.
/**
 * The desk's moves on a new idea (Paper "KEEP · Inbox idea", Kevin 30 Nov 2026): Set up project comes last - the filled button, off while a step
 * is open, an approval said no or the rules' approvals are not steps yet, and `wait` says which; Send back and Reject beside it; Pass on and any
 * other move of the brief (Discuss first) under More. Every key opens the sheet the desk's decision had (onDecide).
 */
export function stepsDeskMoves(c: Pick<ReducedCase, "from" | "steps" | "reopens" | "assigneeRoleId" | "assigneeSeatId" | "routeId" | "cost" | "fromUserId" | "approvals" | "approvalRuns">, state: Pick<State, "approvals" | "rules" | "seats">, brief: IdeaBrief, onDecide: (k: string) => void, t: T, opts: { merge?: boolean } = {}): { moves: Moves; wait: string | null } {
  const blocked = yesBlockedBy(c);
  const wait = blocked === "no" ? t("inbox.decideAfterNo") : blocked === "open" ? t("inbox.decideAfterSteps") : missingRuleApprovals(c, state).length > 0 ? t("inbox.decideAfterRules") : null;
  const on = (key: string) => () => onDecide(key);
  const known = new Set(["yes", "yesWith", "no", "ask", "hand", "merge", "copy", "pdf"]);
  return {
    wait,
    moves: {
      primary: { key: "yes", label: t("inbox.decideSetUp"), disabled: wait !== null, testId: "decide-setup", onSelect: on("yes") },
      quiet: [
        { key: "ask", label: t("inbox.decideSendBack"), sub: t("inbox.decideSendBackSub", { name: c.from }), testId: "decide-send-back", onSelect: on("ask") },
        { key: "no", label: t("inbox.decideReject"), sub: t("inbox.decideRejectSub", { name: c.from }), danger: true, testId: "decide-reject", onSelect: on("no") },
      ],
      // The ⋯ menu (Paper "Inbox · ⋯ more menu"): Pass on, Merge with another idea, then the idea's link and the idea as a PDF.
      more: [{ key: "hand", label: t("inbox.decidePassOn"), sub: t("inbox.decidePassOnSub"), testId: "decide-pass-on", onSelect: on("hand") },
        // Set up project in one step makes the desk its lead (Kevin, 4 Dec 2026); another lead, an open project or a note to the raiser go through the sheet.
        ...(wait === null ? [{ key: "yesWith", label: t("inbox.decideSetUpWith"), sub: t("inbox.decideSetUpWithSub", { name: c.from }), testId: "decide-setup-with", onSelect: on("yesWith") }] : []),
        ...(opts.merge ? [{ key: "merge", label: t("inbox.decideMerge"), sub: t("inbox.decideMergeSub"), testId: "decide-merge", onSelect: on("merge") }] : []),
        { key: "copy", label: t("inbox.decideCopyLink"), testId: "decide-copy-link", onSelect: on("copy") },
        { key: "pdf", label: t("inbox.decideExportPdf"), testId: "decide-export-pdf", onSelect: on("pdf") },
        ...brief.actions.filter((a) => a.live && !known.has(a.key)).map((a) => ({ key: a.key, label: a.label, danger: a.danger, onSelect: on(a.key) }))],
    },
  };
}

export function deskMoves(brief: IdeaBrief, onDecide: (k: string) => void): Moves {
  return sortMoves(brief.actions.filter((d) => d.live).map((d) => ({ key: d.key, label: d.label, danger: d.danger, onSelect: () => onDecide(d.key) })), brief.rec);
}

// Supporters, comments, and the comment box (live when `onComment` is given). A commenter on the org
// chart opens their card: as a popover here (`open` = which one), or wherever `onPerson` sends it
// (the phone's sheet).
export function FeedBody({ brief, feed, open = null, onPerson, onComment }: { brief: IdeaBrief; feed: FeedEntry[]; open?: number | null; onPerson?: (i: number) => void; onComment?: (text: string) => void }) {
  const t = useT();
  const [draft, setDraft] = useState("");
  const post = () => { const t = draft.trim(); if (!t || !onComment) return; onComment(t); setDraft(""); };
  return (
    <>
      {/* How the feed reads, once somebody stands behind it or wrote; the number of comments is on the fold. */}
      {(brief.feed.supporters > 0 || feed.length > 0) && <span className={styles.sentiment}>{brief.feed.sentiment}</span>}
      {feed.map((c, i) => (
        <div key={i} className={styles.comment}>
          {c.person && onPerson ? (
            <span className={styles.commentWho} data-aff="1">
              <button type="button" className={styles.commentPerson} onClick={() => onPerson(i)} aria-expanded={open === i} title={t("leader.viewPerson", { name: c.name })}>
                <span className={styles.commentAvatar} data-avatar={avatarTone(c.name)}>{initialsOf(c.name)}</span>
              </button>
              {open === i && <div className={styles.pop}><PersonCard p={c.person} /></div>}
            </span>
          ) : (
            <span className={styles.commentAvatar} data-mine={c.mine ? "true" : undefined} data-avatar={c.mine ? undefined : avatarTone(c.name)}>{c.mine ? t("leader.me") : initialsOf(c.name)}</span>
          )}
          <div className={styles.commentBody}>
            <div className={styles.commentHead}>
              {c.person && onPerson
                ? <button type="button" className={`${styles.commentName} ${styles.nameBtn}`} onClick={() => onPerson(i)} data-aff="1">{c.name}</button>
                : <span className={styles.commentName}>{c.name}</span>}
              <span className={styles.small}>{c.when}</span>
            </div>
            <span className={styles.small}>{c.role}</span>
            <span className={styles.commentText}>{c.text}</span>
          </div>
        </div>
      ))}
      <div className={styles.compose}>
        {onComment ? (
          <>
            <input className={styles.input} placeholder={t("leader.addComment")} aria-label={t("leader.addComment")} value={draft} onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); post(); } }} />
            <button type="button" className={styles.post} data-live={draft.trim() ? "true" : undefined} onClick={post} disabled={!draft.trim()}>{t("leader.post")}</button>
          </>
        ) : (
          <>
            <input className={styles.input} placeholder={t("leader.addComment")} disabled title={t("leader.commentsSoon")} aria-label={t("leader.addComment")} />
            <button type="button" className={styles.post} disabled>{t("leader.post")}</button>
          </>
        )}
      </div>
    </>
  );
}
