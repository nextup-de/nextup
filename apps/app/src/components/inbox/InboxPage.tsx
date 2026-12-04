"use client";
// The one inbox (plan INB): what is asked of this person in three asks - Decide, Approve or confirm, Do my part - from
// `inboxItems`, each group headed by its count, and the notices below when there are any. A decide item opens in place
// with the same detail the leader inbox uses, the walk through the inbox in the side view beside it (InboxOpen); every
// other item goes to its own page. Same for every role, in the demo and on a company. Quiet (DESIGN_RULES
// §9): the bar names the page, so its heading is for screen readers only; a row is its title and one fact.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { inboxIdeas } from "@/components/dashboard/derive";
import { IdeaDetail } from "@/components/dashboard/leader/IdeaDetail";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { BulkBar } from "@/components/overload/BulkBar";
import { DeskLoadCard } from "@/components/overload/DeskLoadCard";
import { PersonFace, SectionCard } from "@/components/ui/elements";
import { FeedCard, HistoryCard, IdeaSide } from "@/components/cases/IdeaSide";
import { IdeaSteps } from "@/components/cases/IdeaSteps";
import { followingOf, type FollowingRow } from "@/features/inbox/following";
import { ideaPath } from "@/features/ideas/page-path";
import { inboxItems, type InboxAsk, type InboxItem, type InboxKind } from "@/features/inbox";
import { noticesBesideItems, type NoticeView } from "@/features/inbox/notices";
import { deskLoads } from "@/features/overload/load";
import { triageFor } from "@/features/overload/bulk";
import { projectDesk } from "@/features/inbox/sources/projects";
import { inboxWalk, openIdOf as openId, opensInPlace } from "@/features/inbox/walk";
import { moveLabel } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { showInboxCase } from "@/lib/demo-controls";
import { useIdInUrl } from "@/lib/use-url-id";
import { markNoticesReadAction } from "@/server/actions/notices";
import { commentsOn } from "@/features/cases/selectors";
import { raisedWith } from "@/features/cases/rows";
import { InboxOpen } from "./InboxOpen";
import { inboxInputOf } from "./inboxInput";
import { useOpenItem } from "./useOpenItem";
import styles from "./InboxPage.module.css";


const ASKS: readonly InboxAsk[] = ["decide", "confirm", "part"];
const ASK_TITLE: Record<InboxAsk, MessageKey> = { decide: "inbox.askDecide", confirm: "inbox.sectionConfirm", part: "inbox.askPart" };
/** Every kind says what it asks for; a project move is named by its move on the row itself (kindText). */
const KIND: Record<Exclude<InboxKind, "case">, MessageKey> = {
  idea: "inbox.kindIdea", view: "inbox.kindView", question: "inbox.kindQuestion", confirm: "inbox.kindConfirm",
  reward: "inbox.kindReward", move: "inbox.kindMove", lead: "inbox.kindLead", invitation: "inbox.kindInvitation", approval: "inbox.kindApproval",
  stalled: "inbox.kindStalled", vacant: "inbox.kindVacant", update: "inbox.kindUpdate", appeal: "inbox.kindAppeal",
  help: "inbox.kindHelp", baseline: "inbox.kindBaseline", suggestion: "inbox.kindSuggestion", comment: "inbox.kindComment", step: "inbox.answerStep",
};
/** Why a case is back on the list (plan NOR, D26). */
const CAUSE: Record<NonNullable<InboxItem["cause"]>, MessageKey> = {
  reopened: "caseNo.cameBack", passed: "caseNo.passedToYou", back: "inbox.causeBack", up: "inbox.causeUp", moved: "caseNo.movedToYou",
};
// A decide item is opened by the id of its case or idea (the ?id= of its link). A project's own decide item (a stalled project, one with no
// lead) has no case detail: its row is the link to the project page (plan MOV, D28). A second look is answered on its
// case page (a link), not in this list's pane (features/inbox/walk.ts).

const PHONE = "(max-width: 760px)";
const onPhoneChange = (fn: () => void) => { const m = window.matchMedia(PHONE); m.addEventListener("change", fn); return () => m.removeEventListener("change", fn); };

export function InboxPage({ initialId, notices }: { initialId?: string; notices: NoticeView[] }) {
  const ctx = useDemo();
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const { S, me, ready, href, serverMode, tenant, f } = ctx;
  const [cid, setCid] = useState<string | null>(initialId ?? null);
  const phone = useSyncExternalStore(onPhoneChange, () => window.matchMedia(PHONE).matches, () => false);
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState(false);
  // Selection mode (plan OVL, D21): decide items of one desk are ticked, then passed on or asked in bulk.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [pending, start] = useTransition();
  // Paper, "Inbox list · To review": a search behind its icon and the order of the ideas to decide (due first, or latest first).
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [latestFirst, setLatestFirst] = useState(false);
  // The Following tab (Kevin, 30 Nov 2026): the ideas where I added a step that waits on someone else. No tab strip while it is empty (§6).
  // null: not picked yet - To review, or Following while nothing waits to review (a member who only follows ideas, Kevin 1 Dec 2026).
  const [tab, setTab] = useState<"review" | "following" | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const detail = useOpenItem(cid, () => setCid(null));
  const isOpen = cid !== null && detail !== null;
  // The open item is in the address (?id=), so a link, a reload and Back land on it.
  useIdInUrl(cid, (id) => setCid(id));
  // The static demo's controls follow along: a case opened here by hand is a step they pass over.
  useEffect(() => showInboxCase(isOpen ? cid : null), [isOpen, cid]);

  if (!ready) return <PageSkeleton kind="inbox" />;

  const input = inboxInputOf(ctx);
  const items = inboxItems(input);
  const desk = projectDesk(input);
  // Why a case is back on the list: its plain cause, a pass who passed it (plan REM, I1). The pass's reason is in the open item.
  const causeText = (cause: NonNullable<InboxItem["cause"]>, i: InboxItem): string =>
    cause === "passed" && i.fromRole ? t("inbox.passedByNoWhy", { role: i.fromRole }) : t(CAUSE[cause]);
  // What is asked, for a row that is not decided here: a comment row how many are new, a project move which move it is ("Take
  // the baseline"), a result to confirm what is asked and why it is on this desk, as the project desk words it (decision Q6.15),
  // every other row its kind.
  const moveOf = (i: InboxItem) => desk.find((x) => x.project.id === i.projectId && (i.kind === "confirm" ? x.move === "confirm" : i.kind === "move" && (x.why === "lead" || x.why === "escalated")));
  const askedText = (i: InboxItem): string => {
    if (i.kind === "comment") return t(i.count === 1 ? "inbox.commentOne" : "inbox.commentMany", { n: i.count ?? 0 });
    const d = moveOf(i);
    if (d && i.kind === "confirm") return `${moveLabel(d.move, locale)} · ${t(d.why === "confirmUp" ? "projects.deskConfirmLate" : "projects.deskSecondPerson")}`;
    return d ? moveLabel(d.move, locale) : i.kind === "case" ? "" : t(KIND[i.kind]);
  };
  // A case to decide on a desk may be selected; one desk at a time, the first selection fixes it.
  const selectable = (i: InboxItem) => i.ask === "decide" && i.kind === "case" && i.caseId !== undefined && i.projectId === undefined;
  const deskOf = (i: InboxItem) => i.deskRoleId ?? "-";
  const anySelectable = items.some(selectable);
  const firstPicked = items.find((i) => selectable(i) && selected.has(i.caseId!));
  const selectedCases = S.cases.filter((c) => selected.has(c.id));
  const triage = triageFor(deskLoads(S, S.day), me);
  const toggle = (id: string) => setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const leaveSelecting = () => { setSelecting(false); setSelected(new Set()); };
  const pick = (id: string) => setCid(id);
  // A notice about a row of the list above is that row's echo: the row is where to act, so the notice waits until it is gone.
  const shown = noticesBesideItems(notices, items);
  const unread = shown.filter((n) => !n.read && !readIds.has(n.id));
  const markAll = () => start(async () => {
    const r = await markNoticesReadAction(tenant.slug);
    if (!r.ok) { setFailed(true); return; }
    setFailed(false);
    setReadIds(new Set(notices.map((n) => n.id))); // the server marked every one, the hidden echoes too
    router.refresh();
  });
  const markOne = (id: string) => start(async () => {
    const r = await markNoticesReadAction(tenant.slug, [id]);
    if (r.ok) { setReadIds((s) => new Set(s).add(id)); router.refresh(); } else setFailed(true);
  });

  // Who raised each item to decide, the fact its row shows: the idea's proposer ("C. Ilg, Ops") or the case's raiser.
  const ideaBy = new Map(inboxIdeas(ctx).map((x) => [x.id, x.proposedBy.split(", ")[0]]));
  const whoOf = (i: InboxItem) => { const id = openId(i); return ideaBy.get(id) ?? S.cases.find((c) => c.id === id)?.from ?? ""; };
  // The walk through the inbox beside the open item, and the open idea's pages under its row (features/inbox/walk.ts).
  const walk = inboxWalk(items);
  const openCase = cid !== null ? S.cases.find((c) => c.id === cid) : undefined;
  const counts = openCase ? { files: raisedWith(openCase).attachments || undefined, chats: commentsOn(ctx.log, openCase.id).length || undefined } : {};

  // What the list shows: every item, or those whose title, text or raiser holds the search; ideas to decide latest first on request.
  const caseOf = (i: InboxItem) => (i.ask === "decide" && i.caseId ? S.cases.find((c) => c.id === i.caseId) : undefined);
  const needle = query.trim().toLowerCase();
  const matches = (i: InboxItem) => {
    if (!needle) return true;
    const k = caseOf(i);
    return [i.title, k?.body, k?.from, k?.fromDept].some((s) => s?.toLowerCase().includes(needle));
  };
  const listed = items.filter(matches);
  const following = followingOf(S, me.userId, ctx.log.events);
  const onFollowing = following.length > 0 && (tab === "following" || (tab === null && items.length === 0));
  const inOrder = (list: InboxItem[]) => latestFirst
    ? [...list].sort((a, b) => (caseOf(b)?.raisedDay ?? -Infinity) - (caseOf(a)?.raisedDay ?? -Infinity))
    : list;
  // ↑ and ↓ walk the rows; Enter opens the one in focus (every row is a button or a link).
  const onListKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-testid="inbox-row"]'));
    if (rows.length === 0) return;
    e.preventDefault();
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const next = at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)));
    rows[next].focus();
  };

  // One fact per row (DESIGN_RULES §9): why it is back on the list, else who raised what is to decide here, else what is asked.
  const factOf = (i: InboxItem): string => {
    if (i.cause) return causeText(i.cause, i);
    const who = i.ask === "decide" && opensInPlace(i) ? whoOf(i) : "";
    return who || askedText(i);
  };

  // The notices: below the lists, only when there are any. Not under an open item: the item is what is in front of you.
  const noticesCard = shown.length === 0 ? null : (
    <SectionCard
      title={t("inbox.notices")}
      name="inbox-notices"
      action={serverMode && unread.length > 0 ? <button type="button" className={styles.markAll} onClick={markAll} disabled={pending}>{t("inbox.markAllRead")}</button> : undefined}
    >
      <ul className={styles.notices}>
        {shown.map((n) => {
          const isRead = n.read || readIds.has(n.id);
          return (
            <li key={n.id} className={styles.notice} data-testid="inbox-notice" data-read={isRead ? "true" : "false"}>
              <span className={styles.unreadDot} data-on={isRead ? undefined : "true"} aria-hidden="true" />
              <span className={styles.noticeMain}>
                <span className={styles.noticeSubject}>{n.subject}{!isRead && <span className={styles.srOnly}> ({t("inbox.unread")})</span>}</span>
                <span className={styles.noticeText}>{n.text.split("\n")[0]}</span>
              </span>
              <span className={styles.noticeActions}>
                {n.link && /^https?:\/\//.test(n.link) ? <a href={n.link} className={styles.link}>{t("inbox.openLink")}</a> : n.link && n.link.startsWith("/") ? <Link href={href(n.link)} className={styles.link}>{t("inbox.openLink")}</Link> : null}
                {!isRead && serverMode && <button type="button" className={styles.link} onClick={() => markOne(n.id)} disabled={pending}>{t("inbox.markRead")}</button>}
              </span>
            </li>
          );
        })}
        </ul>
      {failed && <p className={styles.error} role="alert">{t("inbox.markFailed")}</p>}
    </SectionCard>
  );

  if (isOpen && !phone && cid !== null) {
    return (
      <div className={styles.page}>
        <InboxOpen items={walk} openId={cid} counts={counts} detail={detail} onPick={pick} onClose={() => setCid(null)} sheetOpen={!!ctx.sheet} />
      </div>
    );
  }

  // On a phone the item is the page: the same detail in one column, "Your move" on top; its close goes back to the list.
  if (isOpen && phone) {
    // Paper "Phone · Inbox idea": a bar on top - back to the Inbox, where this idea stands among those to review, and up and down to the next.
    const at = walk.findIndex((w) => w.id === cid);
    const go = (w: (typeof walk)[number] | undefined) => { if (w) { if (w.inPlace) pick(w.id); else router.push(href(w.href)); } };
    return (
      <div className={styles.page}>
        <nav className={styles.phoneHead} aria-label={t("inbox.phoneWalk")} data-testid="inbox-phone-head">
          <button type="button" className={styles.phoneBack} onClick={() => setCid(null)}><span aria-hidden="true">‹</span>{t("inbox.title")}</button>
          {at >= 0 && <span className={styles.phoneAt}>{t("inbox.phoneAt", { i: at + 1, n: walk.length })}</span>}
          <span className={styles.phoneArrows}>
            <button type="button" className={styles.phoneArrow} aria-label={t("inbox.phonePrev")} disabled={at <= 0} onClick={() => go(walk[at - 1])} data-testid="inbox-phone-prev">↑</button>
            <button type="button" className={styles.phoneArrow} aria-label={t("inbox.phoneNext")} disabled={at < 0 || at >= walk.length - 1} onClick={() => go(walk[at + 1])} data-testid="inbox-phone-next">↓</button>
          </span>
        </nav>
        <IdeaDetail key={detail.idea.id} {...detail} steps={openCase ? <IdeaSteps c={openCase} /> : undefined} side={openCase ? <IdeaSide c={openCase} /> : undefined}
          phoneTabs={openCase ? { feed: <FeedCard c={openCase} flat />, history: <HistoryCard c={openCase} flat /> } : undefined} />
      </div>
    );
  }

  return (
    <div className={styles.page} data-list="true" ref={topRef}>
      <h1 className={styles.srOnly}>{t("inbox.title")}</h1>

      {/* The seat above a loaded desk cannot open the Dashboard (OVL D36): the same card, for the desks it may share the load of, sits here. */}
      <DeskLoadCard shareOnly />
      {triage.map((d) => (
        <p key={d.roleId} className={styles.triage} data-testid="inbox-triage" data-level={d.level} role="status">
          <span>{t(d.key)}</span>
          {d.lateKey ? <span className={styles.triageLate}>{t(d.lateKey, { count: d.late })}</span> : null}
        </p>
      ))}
      {(items.length > 0 || following.length > 0) && (
        <div className={styles.toolbar}>
          {following.length > 0 && (
            <span className={styles.tabs} role="tablist" aria-label={t("inbox.title")}>
              <button type="button" role="tab" className={styles.tab} aria-selected={!onFollowing} onClick={() => setTab("review")} data-testid="inbox-tab-review">
                {t("inbox.tabReview")} <span className={styles.tabCount}>{items.length}</span>
              </button>
              <button type="button" role="tab" className={styles.tab} aria-selected={onFollowing} onClick={() => setTab("following")} data-testid="inbox-tab-following">
                {t("inbox.tabFollowing")} <span className={styles.tabCount}>{following.length}</span>
              </button>
            </span>
          )}
          {onFollowing ? <span /> : anySelectable ? (
            <button type="button" className={styles.select} aria-pressed={selecting} onClick={() => (selecting ? leaveSelecting() : setSelecting(true))} data-testid="inbox-select">{t("overload.inbox.select")}</button>
          ) : <span />}
          <span className={styles.tools}>
            {searching || query ? (
              <input
                type="search"
                className={styles.search}
                value={query}
                autoFocus
                placeholder={t("inbox.search")}
                aria-label={t("inbox.search")}
                onChange={(e) => setQuery(e.target.value)}
                onBlur={() => { if (!query.trim()) setSearching(false); }}
                onKeyDown={(e) => { if (e.key === "Escape") { setQuery(""); setSearching(false); } }}
                data-testid="inbox-search"
              />
            ) : (
              <button type="button" className={styles.tool} data-icon="true" aria-label={t("inbox.search")} onClick={() => setSearching(true)} data-testid="inbox-search-open">
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m16 16 5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              </button>
            )}
            <button type="button" className={styles.tool} onClick={() => setLatestFirst((v) => !v)} data-testid="inbox-sort">
              <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2.5v11M2.5 11 5 13.5 7.5 11M11 13.5v-11M8.5 5 11 2.5 13.5 5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              {t(latestFirst ? "inbox.latestFirst" : "inbox.dueFirst")}
            </button>
          </span>
        </div>
      )}
      {selecting && <div className={styles.bulk}><BulkBar cases={selectedCases} onDone={() => setSelected(new Set())} /></div>}

      <div className={styles.body}>
        <div className={styles.lists} onKeyDown={onListKey}>
          {onFollowing ? (
            <FollowingList rows={following.filter((r) => !query.trim() || r.title.toLowerCase().includes(query.trim().toLowerCase()))} latestFirst={latestFirst} />
          ) : items.length === 0 ? (
            <SectionCard name="inbox-empty"><p className={styles.empty}>{t("inbox.empty")}</p></SectionCard>
          ) : listed.length === 0 ? (
            <SectionCard name="inbox-no-match"><p className={styles.empty}>{t("inbox.noMatch", { q: query.trim() })}</p></SectionCard>
          ) : ASKS.map((ask) => {
            const list = inOrder(listed.filter((i) => i.ask === ask));
            if (list.length === 0) return null;
            return (
              <SectionCard key={ask} title={t(ASK_TITLE[ask])} name={`inbox-${ask}`} action={<span className={styles.count} data-testid="inbox-count">{list.length}</span>}>
                <ul className={styles.list}>
                  {list.map((i) => {
                    const open = ask === "decide" && opensInPlace(i) && cid === openId(i);
                    // An idea to decide reads as Paper's "To review" row: who raised it and where, the first lines of it, the day it came and
                    // how long is left. Everything else keeps its one line.
                    const kase = ask === "decide" && i.caseId ? S.cases.find((c) => c.id === i.caseId) : undefined;
                    const left = i.dueDay === null ? null : i.dueDay - S.day;
                    const due = i.late ? <span className={styles.badge} data-tone="late">{left !== null && left < 0 ? t("inbox.daysLate", { n: -left }) : t("inbox.late")}</span>
                      : i.dueSoon ? <span className={styles.badge} data-tone="soon">{left !== null && left >= 0 ? t("inbox.daysLeft", { n: left }) : t("inbox.dueSoon")}</span>
                      : kase && left !== null && left > 0 ? <span className={styles.badge}>{t("inbox.daysLeft", { n: left })}</span> : null;
                    const fact = i.cause ? <span className={styles.rowKind} data-testid="inbox-cause" data-cause={i.cause}>{factOf(i)}</span> : factOf(i) ? <span className={styles.rowKind}>{factOf(i)}</span> : null;
                    const body = kase ? (
                      <>
                        <PersonFace name={kase.from} />
                        <span className={styles.rowMain}>
                          <span className={styles.rowTitle} data-testid="inbox-row-title">{i.title}</span>
                          <span className={styles.rowFrom}>{[kase.from, kase.fromDept].filter(Boolean).join(" · ")}</span>
                          {i.cause && fact}
                          {kase.body.trim() && <span className={styles.rowText}>{kase.body.trim()}</span>}
                        </span>
                        <span className={styles.rowSide}>
                          <span className={styles.rowDay}>{f(kase.raisedDay)}</span>
                          {due}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className={styles.rowMain}>
                          <span className={styles.rowTitle} data-testid="inbox-row-title">{i.title}</span>
                          {fact}
                        </span>
                        {due}
                      </>
                    );
                    const choosable = selecting && selectable(i);
                    const blocked = choosable && firstPicked !== undefined && deskOf(firstPicked) !== deskOf(i);
                    return (
                      <li key={i.id}>
                        {choosable ? (
                          <label className={styles.row} data-testid="inbox-row" data-ask={ask} data-kind={i.kind} data-select="true" data-late={i.late ? "true" : undefined} data-soon={i.dueSoon ? "true" : undefined}>
                            <input type="checkbox" className={styles.check} checked={selected.has(i.caseId!)} disabled={blocked} onChange={() => toggle(i.caseId!)} aria-label={i.title} />
                            {body}
                          </label>
                        ) : ask === "decide" && opensInPlace(i)
                          ? <button type="button" className={styles.row} data-testid="inbox-row" data-ask={ask} data-kind={i.kind} data-late={i.late ? "true" : undefined} data-soon={i.dueSoon ? "true" : undefined} data-active={open ? "true" : undefined} aria-current={open ? "true" : undefined} onClick={() => pick(openId(i))}>{body}</button>
                          : <Link href={href(i.href)} className={styles.row} data-testid="inbox-row" data-ask={ask} data-kind={i.kind} data-late={i.late ? "true" : undefined} data-soon={i.dueSoon ? "true" : undefined}>{body}</Link>}
                        {i.pinned ? <span className={styles.pinned} data-testid="inbox-pinned">{t("overload.inbox.pinned")}</span> : null}
                      </li>
                    );
                  })}
                </ul>
                {ask === "decide" && <p className={styles.keys} aria-hidden="true">{t("inbox.keys")}</p>}
              </SectionCard>
            );
          })}
        </div>
      </div>

      {noticesCard}
    </div>
  );
}

/** The Following tab's list (Paper "KEEP · Inbox list · Following tab"): who raised it and where, how many steps are done, what it waits on or the
 *  latest line said in a step's chat, the day, and how long it has waited (a trial: until when). Each row opens the idea's page. */
function FollowingList({ rows, latestFirst }: { rows: FollowingRow[]; latestFirst: boolean }) {
  const t = useT();
  const { href, f } = useDemo();
  const list = latestFirst ? rows : [...rows].sort((a, b) => (b.waiting?.days ?? 0) - (a.waiting?.days ?? 0));
  if (list.length === 0) return <SectionCard name="inbox-following-empty"><p className={styles.empty}>{t("inbox.followingNone")}</p></SectionCard>;
  return (
    <SectionCard name="inbox-following">
      <ul className={styles.list}>
        {list.map((r) => {
          const st = r.waiting?.step ?? null;
          const what = st === null ? "" : st.title ? `${st.to || r.from}: ${st.title}` : st.to || r.from;
          return (
            <li key={r.caseId}>
              <Link href={href(ideaPath(r.caseId))} className={styles.row} data-testid="inbox-following-row">
                <PersonFace name={r.from} />
                <span className={styles.rowMain}>
                  <span className={styles.rowTitle}>{r.title}</span>
                  <span className={styles.rowFrom}>{[r.from, r.fromDept, r.total > 0 ? t("inbox.followingDone", { done: r.done, n: r.total }) : ""].filter(Boolean).join(" · ")}</span>
                  <span className={styles.rowText}>{r.said ? <><b>{r.said.by}:</b> {r.said.text}</> : st === null ? t("inbox.followingDecision") : t("inbox.followingWaiting", { what })}</span>
                </span>
                <span className={styles.rowSide}>
                  <span className={styles.rowDay}>{f(r.updatedDay)}</span>
                  {r.waiting && st && <span className={styles.badge}>{st.kind === "trial" && st.endDay !== null ? t("inbox.followingUntil", { date: f(st.endDay) }) : r.waiting.days === 0 ? t("inbox.followingToday") : t("inbox.followingDays", { n: r.waiting.days })}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className={styles.keys} aria-hidden="true">{t("inbox.keys")}</p>
    </SectionCard>
  );
}
