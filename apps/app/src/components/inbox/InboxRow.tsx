"use client";
import Link from "next/link";
import { useWorkspace } from "@/components/workspace/contexts";
import { PersonFace } from "@/components/ui/elements";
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

/** One row of an ask: a checkbox in selection mode, a button for an item that opens in place, else the link to its page. */
export function InboxRow({ i, ask, cid, factText, choosable, blocked, checked, onToggle, pick }: Props) {
  const t = useT();
  const { S, href, f } = useWorkspace();
  const open = ask === "decide" && opensInPlace(i) && cid === openId(i);
  // An idea to decide reads as Paper's "To review" row: who raised it and where, the first lines of it, the day it came and
  // how long is left. Everything else keeps its one line.
  const kase = ask === "decide" && i.caseId ? S.cases.find((c) => c.id === i.caseId) : undefined;
  const left = i.dueDay === null ? null : i.dueDay - S.day;
  const due = i.late ? <span className={styles.badge} data-tone="late">{left !== null && left < 0 ? t("inbox.daysLate", { n: -left }) : t("inbox.late")}</span>
    : i.dueSoon ? <span className={styles.badge} data-tone="soon">{left !== null && left >= 0 ? t("inbox.daysLeft", { n: left }) : t("inbox.dueSoon")}</span>
    : kase && left !== null && left > 0 ? <span className={styles.badge}>{t("inbox.daysLeft", { n: left })}</span> : null;
  const fact = i.cause ? <span className={styles.rowKind} data-testid="inbox-cause" data-cause={i.cause}>{factText}</span> : factText ? <span className={styles.rowKind}>{factText}</span> : null;
  const body = kase ? (
    <>
      <PersonFace name={kase.from} />
      <span className={styles.rowMain}>
        <span className={styles.rowTitle} data-testid="inbox-row-title">{i.title}</span>
        <span className={styles.rowFrom}>{[kase.from, kase.fromDept].filter(Boolean).join(" · ")}</span>
        {i.cause && fact}
        {kase.body.trim() && <span className={styles.rowText}>{readableLines(kase.body.trim())}</span>}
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
  return (
    <li>
      {choosable ? (
        <label className={styles.row} data-testid="inbox-row" data-ask={ask} data-kind={i.kind} data-select="true" data-late={i.late ? "true" : undefined} data-soon={i.dueSoon ? "true" : undefined}>
          <input type="checkbox" className={styles.check} checked={checked} disabled={blocked} onChange={onToggle} aria-label={i.title} />
          {body}
        </label>
      ) : ask === "decide" && opensInPlace(i)
        ? <button type="button" className={styles.row} data-testid="inbox-row" data-ask={ask} data-kind={i.kind} data-late={i.late ? "true" : undefined} data-soon={i.dueSoon ? "true" : undefined} data-active={open ? "true" : undefined} aria-current={open ? "true" : undefined} onClick={() => pick(openId(i))}>{body}</button>
        : <Link href={href(i.href)} className={styles.row} data-testid="inbox-row" data-ask={ask} data-kind={i.kind} data-late={i.late ? "true" : undefined} data-soon={i.dueSoon ? "true" : undefined}>{body}</Link>}
      {i.pinned ? <span className={styles.pinned} data-testid="inbox-pinned">{t("overload.inbox.pinned")}</span> : null}
    </li>
  );
}
