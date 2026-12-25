"use client";
// The bell left of the avatar (Paper "Notifications · interactions", "Notifications · from idea to project"): what happened to my ideas and the things
// asked of me, for every role. A count only for what needs me, never for everything unread. Opened: "Needs you" first, then "Earlier", one line per
// thing; a row opens the place and marks it read; "Mark all read"; "Show all" is the Inbox, "Settings" the profile's switches. What I must decide
// stays in the Inbox. Only with a database: a demo company stores no notices.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useShell, useShellState, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { avatarTone } from "@/lib/avatar";
import { needsYou, type NoticeView } from "@/features/notify/notices";
import { useT } from "@/i18n/client";
import { markNoticesReadAction } from "@/server/actions/notices";
import styles from "./NoticeBell.module.css";
import { faceInitials } from "@/lib/utils/format";

const SHOWN = 8;

export function NoticeBell({ notices }: { notices: NoticeView[] }) {
  const { tenant, href, log } = useWorkspace();
  const { setPop, togglePop } = useShell();
  // Who it came from (Paper "Notifications · interactions" 2): the actor of the event a notice was about, as the log has it.
  const senderOf = (n: NoticeView): string | null => { const e = n.eventId ? log.events.find((x) => x.id === n.eventId) : undefined; return e && !e.actor.startsWith("system:") ? e.actor : null; };
  const { pop } = useShellState();
  const t = useT();
  const router = useRouter();
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const open = pop === "bell";
  const isRead = (n: NoticeView) => n.read || readIds.has(n.id);
  const { S } = useWorkspace();
  const { me } = useViewer();
  // A pass to another desk asks the new desk, not the raiser: the raiser's copy sits under "Earlier" (Paper "Notifications · from idea to project").
  const raisersPass = (n: NoticeView) => n.template === "loop.case.handed" && me.userId !== null && S.cases.some((c) => c.id === n.subjectId && c.fromUserId === me.userId);
  const needs = notices.filter((n) => needsYou(n.template) && !raisersPass(n) && !isRead(n));
  const unread = notices.some((n) => !isRead(n));
  const earlier = notices.filter((n) => !needs.includes(n)).slice(0, Math.max(0, SHOWN - needs.length));

  // A click outside closes it; Escape too.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setPop(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPop(null); };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open, setPop]);

  const mark = (ids?: string[]) => {
    setReadIds((prev) => new Set([...prev, ...(ids ?? notices.map((n) => n.id))]));
    start(async () => { await markNoticesReadAction(tenant.slug, ids); router.refresh(); });
  };
  const row = (n: NoticeView) => {
    const body = (
      <>
        <span className={styles.dot} data-on={isRead(n) ? undefined : "true"} aria-hidden="true" />
        {senderOf(n) ? <span className={styles.face} data-avatar={avatarTone(senderOf(n) ?? "")} aria-hidden="true">{faceInitials(senderOf(n) ?? "")}</span> : <span className={styles.face} data-none="true" aria-hidden="true" />}
        <span className={styles.rowMain}>
          <span className={styles.rowSubject}>{n.subject}</span>
          <span className={styles.rowText}>{n.text.split("\n").find((l) => l.trim() && !/^[A-ZÄÖÜ][^,]{0,40},$/.test(l.trim())) ?? ""}</span>
        </span>
      </>
    );
    const go = () => { if (!isRead(n)) mark([n.id]); setPop(null); };
    return (
      <li key={n.id} className={styles.item}>
        {n.link && n.link.startsWith("/") ? <Link href={href(n.link)} className={styles.row} onClick={go} data-testid="bell-row">{body}</Link>
          : n.link ? <a href={n.link} className={styles.row} onClick={go} data-testid="bell-row">{body}</a>
          : <button type="button" className={styles.row} onClick={go} data-testid="bell-row">{body}</button>}
        {/* Hover: mark it read without opening it (Paper "Notifications · interactions" 3). */}
        {!isRead(n) && <button type="button" className={styles.check} onClick={() => mark([n.id])} title={t("inbox.markRead")} aria-label={t("inbox.markRead")} data-testid="bell-mark-one">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L19 7" /></svg>
        </button>}
      </li>
    );
  };

  return (
    <div className={styles.wrap} ref={box}>
      <button type="button" className={styles.bell} onClick={() => togglePop("bell")} aria-expanded={open} aria-label={needs.length ? t("shell.bellNeeds", { n: needs.length }) : t("shell.bell")} data-testid="bell">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        {needs.length > 0 ? <span className={styles.count} data-testid="bell-count">{needs.length}</span> : unread ? <span className={styles.new} aria-hidden="true" /> : null}
      </button>
      {open && (
        <div className={styles.panel} role="dialog" aria-label={t("shell.bellTitle")}>
          <div className={styles.head}>
            <span className={styles.title}>{t("shell.bellTitle")}</span>
            {unread && <button type="button" className={styles.link} onClick={() => mark()}>{t("inbox.markAllRead")}</button>}
          </div>
          {notices.length === 0 ? <p className={styles.empty}>{t("shell.bellEmpty")}</p> : (
            <>
              {needs.length > 0 && <><p className={styles.group}>{t("shell.bellNeedsYou")}</p><ul className={styles.list}>{needs.slice(0, SHOWN).map(row)}</ul></>}
              {earlier.length > 0 && <><p className={styles.group}>{t("shell.bellEarlier")}</p><ul className={styles.list}>{earlier.map(row)}</ul></>}
            </>
          )}
          <div className={styles.foot}>
            <Link href={href("/inbox")} className={styles.link} onClick={() => setPop(null)}>{t("shell.bellShowAll")}</Link>
            <Link href={href("/profile")} className={styles.link} onClick={() => setPop(null)}>{t("shell.bellSettings")}</Link>
          </div>
        </div>
      )}
    </div>
  );
}
