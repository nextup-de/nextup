"use client";
import Link from "next/link";
import { useWorkspace } from "@/components/workspace/contexts";
import { PersonFace } from "@/components/ui/elements";
import type { ReducedCase } from "@/features/cases/reducer";
import type { InboxAsk, InboxItem } from "@/features/inbox";
import { readableLines } from "@/features/ideas/prompts";
import { openIdOf as openId, opensInPlace } from "@/features/inbox/walk";
import { useT } from "@/i18n/client";
import styles from "./InboxPage.module.css";

type Props = {
  i: InboxItem;
  ask: InboxAsk;
  /** The id of the item open beside the list, if any. */
  cid: string | null;
  factText: string;
  /** In selection mode, and this row may be ticked; `blocked` while another desk's row is ticked. */
  choosable: boolean;
  blocked: boolean;
  checked: boolean;
  onToggle: () => void;
  pick: (id: string) => void;
};

/** How long is left: late, due soon, or - on an idea to decide - the days there are. */
function DueBadge({ i, left, always }: { i: InboxItem; left: number | null; always: boolean }) {
  const t = useT();
  if (i.late) return <span className={styles.badge} data-tone="late">{left !== null && left < 0 ? t("inbox.daysLate", { n: -left }) : t("inbox.late")}</span>;
  if (i.dueSoon) return <span className={styles.badge} data-tone="soon">{left !== null && left >= 0 ? t("inbox.daysLeft", { n: left }) : t("inbox.dueSoon")}</span>;
  return always && left !== null && left > 0 ? <span className={styles.badge}>{t("inbox.daysLeft", { n: left })}</span> : null;
}

/** What a row says. An idea to decide reads as Paper's "To review" row: who raised it and where, the first lines of it, the day
 *  it came and how long is left. Everything else keeps its one line. */
function RowBody({ i, kase, factText }: { i: InboxItem; kase: ReducedCase | undefined; factText: string }) {
  const { S, f } = useWorkspace();
  const due = <DueBadge i={i} left={i.dueDay === null ? null : i.dueDay - S.day} always={!!kase} />;
  const title = <span className={styles.rowTitle} data-testid="inbox-row-title">{i.title}</span>;
  const cause = i.cause && <span className={styles.rowKind} data-testid="inbox-cause" data-cause={i.cause}>{factText}</span>;
  if (!kase) {
    return (
      <>
        <span className={styles.rowMain}>
          {title}
          {cause || (factText && <span className={styles.rowKind}>{factText}</span>)}
        </span>
        {due}
      </>
    );
  }
  const text = kase.body.trim();
  return (
    <>
      <PersonFace name={kase.from} />
      <span className={styles.rowMain}>
        {title}
        <span className={styles.rowFrom}>{[kase.from, kase.fromDept].filter(Boolean).join(" · ")}</span>
        {cause}
        {text && <span className={styles.rowText}>{readableLines(text)}</span>}
      </span>
      <span className={styles.rowSide}>
        <span className={styles.rowDay}>{f(kase.raisedDay)}</span>
        {due}
      </span>
    </>
  );
}

/** One row of an ask: a checkbox in selection mode, a button for an item that opens in place, else the link to its page. */
export function InboxRow({ i, ask, cid, factText, choosable, blocked, checked, onToggle, pick }: Props) {
  const t = useT();
  const { S, href } = useWorkspace();
  const inPlace = ask === "decide" && opensInPlace(i);
  const open = (inPlace && cid === openId(i)) || undefined;
  const kase = ask === "decide" && i.caseId ? S.cases.find((c) => c.id === i.caseId) : undefined;
  const body = <RowBody i={i} kase={kase} factText={factText} />;
  const row = { className: styles.row, "data-testid": "inbox-row", "data-ask": ask, "data-kind": i.kind, "data-late": i.late || undefined, "data-soon": i.dueSoon || undefined };
  return (
    <li>
      {choosable ? (
        <label {...row} data-select="true">
          <input type="checkbox" className={styles.check} checked={checked} disabled={blocked} onChange={onToggle} aria-label={i.title} />
          {body}
        </label>
      ) : inPlace
        ? <button type="button" {...row} data-active={open} aria-current={open} onClick={() => pick(openId(i))}>{body}</button>
        : <Link href={href(i.href)} {...row}>{body}</Link>}
      {i.pinned ? <span className={styles.pinned} data-testid="inbox-pinned">{t("overload.inbox.pinned")}</span> : null}
    </li>
  );
}
