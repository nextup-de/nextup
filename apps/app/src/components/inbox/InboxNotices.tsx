"use client";
import Link from "next/link";
import { useWorkspace } from "@/components/workspace/contexts";
import { SectionCard } from "@/components/ui/elements";
import type { InboxItem } from "@/features/inbox";
import { noticesBesideItems, type NoticeView } from "@/features/notify/notices";
import { useT } from "@/i18n/client";
import type { useNoticesRead } from "./useNoticesRead";
import styles from "./InboxPage.module.css";

/** The notices: below the lists, only when there are any. Not under an open item: the item is what is in front of you. */
export function InboxNotices({ notices, items, read }: { notices: NoticeView[]; items: InboxItem[]; read: ReturnType<typeof useNoticesRead> }) {
  const t = useT();
  const { href, serverMode } = useWorkspace();
  const { readIds, failed, pending, markAll, markOne } = read;
  // A notice about a row of the list above is that row's echo: the row is where to act, so the notice waits until it is gone.
  const shown = noticesBesideItems(notices, items);
  const unread = shown.filter((n) => !n.read && !readIds.has(n.id));
  if (shown.length === 0) return null;
  return (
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
}
