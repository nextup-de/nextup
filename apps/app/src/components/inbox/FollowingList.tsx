"use client";
import Link from "next/link";
import { useWorkspace } from "@/components/workspace/contexts";
import { PersonFace, SectionCard } from "@/components/ui/elements";
import type { FollowingRow } from "@/features/inbox/following";
import { ideaPath } from "@/features/ideas/page-path";
import { useT } from "@/i18n/client";
import styles from "./InboxPage.module.css";

/** The Following tab's list (Paper "KEEP · Inbox list · Following tab"): who raised it and where, how many steps are done, what it waits on or the
 *  latest line said in a step's chat, the day, and how long it has waited (a trial: until when). Each row opens the idea's page. */
export function FollowingList({ rows, latestFirst }: { rows: FollowingRow[]; latestFirst: boolean }) {
  const t = useT();
  const { href, f } = useWorkspace();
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
