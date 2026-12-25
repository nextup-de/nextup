"use client";
// The one inbox: what is asked of this person in three asks - Decide, Approve or confirm, Do my part - from
// `inboxItems`, each group headed by its count, and the notices below when there are any. A decide item opens in place
// with the same detail the leader inbox uses, the walk through the inbox in the side view beside it (InboxOpen); every
// other item goes to its own page. Same for every role, in the demo and on a company. Quiet (DESIGN_RULES
// §9): the bar names the page, so its heading is for screen readers only; a row is its title and one fact.
import { useEffect, useRef, useState } from "react";
import { useLook, useShellState } from "@/components/workspace/contexts";
import { inboxIdeas } from "@/components/workspace/derive";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { BulkBar } from "@/components/overload/BulkBar";
import { DeskLoadCard } from "@/components/overload/DeskLoadCard";
import { SectionCard } from "@/components/ui/elements";
import { followingOf } from "@/features/inbox/following";
import { inboxItems, type InboxAsk, type InboxItem } from "@/features/inbox";
import type { NoticeView } from "@/features/notify/notices";
import { deskLoads } from "@/features/overload/load";
import { triageFor } from "@/features/overload/bulk";
import { projectDesk } from "@/features/inbox/sources/projects";
import { inboxWalk } from "@/features/inbox/walk";
import { useLocale, useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { showOpenCase } from "./openCase";
import { useIdInUrl } from "@/lib/use-url-id";
import { commentsOn } from "@/features/cases/selectors";
import { raisedWith } from "@/features/cases/rows";
import { FollowingList } from "./FollowingList";
import { InboxNotices } from "./InboxNotices";
import { InboxOpen } from "./InboxOpen";
import { InboxPhone } from "./InboxPhone";
import { InboxRow } from "./InboxRow";
import { InboxToolbar } from "./InboxToolbar";
import { inboxInputOf } from "./inboxInput";
import { onListKey } from "./listKeys";
import { rowFact } from "./rowFact";
import { useInboxFilter } from "./useInboxFilter";
import { useNoticesRead } from "./useNoticesRead";
import { useOpenItem } from "@/components/cases/useOpenItem";
import styles from "./InboxPage.module.css";
import { usePhone } from "@/lib/use-media";


const ASKS: readonly InboxAsk[] = ["decide", "confirm", "part"];
const ASK_TITLE: Record<InboxAsk, MessageKey> = { decide: "inbox.askDecide", confirm: "inbox.sectionConfirm", part: "inbox.askPart" };
// A decide item is opened by the id of its case or idea (the ?id= of its link). A project's own decide item (a stalled project, one with no
// lead) has no case detail: its row is the link to the project page. A second look is answered on its
// case page (a link), not in this list's pane (features/inbox/walk.ts).

export function InboxPage({ initialId, notices }: { initialId?: string; notices: NoticeView[] }) {
  const look = useLook();
  const { S, me, ready } = look;
  const t = useT();
  const locale = useLocale();
  const { sheetOpen } = useShellState();
  const [cid, setCid] = useState<string | null>(initialId ?? null);
  const phone = usePhone();
  const read = useNoticesRead(notices);
  // Selection mode: decide items of one desk are ticked, then passed on or asked in bulk.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const filter = useInboxFilter();
  const { query, latestFirst, tab } = filter;
  const topRef = useRef<HTMLDivElement>(null);
  const detail = useOpenItem(cid, () => setCid(null));
  const isOpen = cid !== null && detail !== null;
  // The open item is in the address (?id=), so a link, a reload and Back land on it.
  useIdInUrl(cid, (id) => setCid(id));
  // Said to whoever follows along from outside (openCase.ts): the static demo's controls pass over a case opened here by hand.
  useEffect(() => showOpenCase(isOpen ? cid : null), [isOpen, cid]);

  if (!ready) return <PageSkeleton kind="inbox" />;

  const input = inboxInputOf(look);
  const items = inboxItems(input);
  const desk = projectDesk(input);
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
  // Who raised each item to decide, the fact its row shows: the idea's proposer ("C. Ilg, Ops") or the case's raiser.
  const ideaBy = new Map(inboxIdeas(look).map((x) => [x.id, x.proposedBy.split(", ")[0]]));
  const factOf = rowFact({ t, locale, desk, ideaBy, cases: S.cases });
  // The walk through the inbox beside the open item, and the open idea's pages under its row (features/inbox/walk.ts).
  const walk = inboxWalk(items);
  const openCase = cid !== null ? S.cases.find((c) => c.id === cid) : undefined;
  const counts = openCase ? { files: raisedWith(openCase).attachments || undefined, chats: commentsOn(look.log, openCase.id).length || undefined } : {};

  // What the list shows: every item, or those whose title, text or raiser holds the search; ideas to decide latest first on request.
  const caseOf = (i: InboxItem) => (i.ask === "decide" && i.caseId ? S.cases.find((c) => c.id === i.caseId) : undefined);
  const needle = query.trim().toLowerCase();
  const matches = (i: InboxItem) => {
    if (!needle) return true;
    const k = caseOf(i);
    return [i.title, k?.body, k?.from, k?.fromDept].some((s) => s?.toLowerCase().includes(needle));
  };
  const listed = items.filter(matches);
  const following = followingOf(S, me.userId, look.log.events);
  const onFollowing = following.length > 0 && (tab === "following" || (tab === null && items.length === 0));
  const inOrder = (list: InboxItem[]) => latestFirst
    ? [...list].sort((a, b) => (caseOf(b)?.raisedDay ?? -Infinity) - (caseOf(a)?.raisedDay ?? -Infinity))
    : list;

  if (isOpen && !phone && cid !== null) {
    return (
      <div className={styles.page}>
        <InboxOpen items={walk} openId={cid} counts={counts} detail={detail} onPick={pick} onClose={() => setCid(null)} sheetOpen={sheetOpen} />
      </div>
    );
  }

  if (isOpen && phone) return <InboxPhone walk={walk} cid={cid} detail={detail} openCase={openCase} pick={pick} onClose={() => setCid(null)} />;

  return (
    <div className={styles.page} data-list="true" ref={topRef}>
      <h1 className={styles.srOnly}>{t("inbox.title")}</h1>

      {/* The seat above a loaded desk cannot open the Dashboard: the same card, for the desks it may share the load of, sits here. */}
      <DeskLoadCard shareOnly />
      {triage.map((d) => (
        <p key={d.roleId} className={styles.triage} data-testid="inbox-triage" data-level={d.level} role="status">
          <span>{t(d.key)}</span>
          {d.lateKey ? <span className={styles.triageLate}>{t(d.lateKey, { count: d.late })}</span> : null}
        </p>
      ))}
      {(items.length > 0 || following.length > 0) && (
        <InboxToolbar filter={filter} reviewCount={items.length} followingCount={following.length} onFollowing={onFollowing} anySelectable={anySelectable}
          selecting={selecting} onSelect={() => (selecting ? leaveSelecting() : setSelecting(true))} />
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
                    const choosable = selecting && selectable(i);
                    const blocked = choosable && firstPicked !== undefined && deskOf(firstPicked) !== deskOf(i);
                    return <InboxRow key={i.id} i={i} ask={ask} cid={cid} factText={factOf(i)} choosable={choosable} blocked={blocked}
                      checked={selected.has(i.caseId!)} onToggle={() => toggle(i.caseId!)} pick={pick} />;
                  })}
                </ul>
                {ask === "decide" && <p className={styles.keys} aria-hidden="true">{t("inbox.keys")}</p>}
              </SectionCard>
            );
          })}
        </div>
      </div>

      <InboxNotices notices={notices} items={items} read={read} />
    </div>
  );
}
