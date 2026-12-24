// "My reports": the bug reports a person sent, with their replies.
// Props in, JSX out.
"use client";

import { personLabel } from "@nextup/contracts";
import { PageHeader, SectionCard } from "@/components/ui/elements";
import { isTicketStatus, ticketLabel, type TicketListRow } from "@/features/tickets";
import { useFormat, useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import styles from "./ReportsView.module.css";

const KIND: Record<string, MessageKey> = { bug: "report.kindBugShort", idea: "report.kindIdeaShort", question: "report.kindQuestionShort" };
const IMPACT: Record<string, MessageKey> = { blocks: "report.impactBlocksShort", annoying: "report.impactAnnoyingShort", cosmetic: "report.impactCosmeticShort" };
const STATUS: Record<"new" | "in_progress" | "fixed" | "closed", MessageKey> = {
  new: "report.statusNew",
  in_progress: "report.statusInProgress",
  fixed: "report.statusFixed",
  closed: "report.statusClosed",
};

type Props = {
  tickets: TicketListRow[];
  /** "/api/acme/tickets" - the screenshot is at `${base}/${id}/screenshot`. Null = don't show them. */
  screenshotBase: string | null;
  offline: boolean;
};

export function ReportsView({ tickets, screenshotBase, offline }: Props) {
  const t = useT();
  const format = useFormat();
  const when = (d: Date) => format.date(d, "dateTime");
  return (
    <section className={styles.wrap}>
      {/* Named by its tab; no lede: the empty sentence says what the page is for. */}
      {offline ? <PageHeader title={t("report.listTitle")} /> : <h1 className="nh-sr">{t("report.listTitle")}</h1>}

      <SectionCard>
      {offline ? (
        <p className={styles.empty}>{t("report.offline")}</p>
      ) : tickets.length === 0 ? (
        <p className={styles.empty}>{t("report.empty")}</p>
      ) : (
        <ol className={styles.list}>
          {tickets.map((tk) => {
            const status = isTicketStatus(tk.status) ? tk.status : "new";
            return (
              <li key={tk.id} className={styles.item}>
                <div className={styles.row}>
                  <span className={styles.label}>{ticketLabel(tk.number)}</span>
                  <span className={styles.kind}>{KIND[tk.kind] ? t(KIND[tk.kind]) : tk.kind}{tk.kind === "bug" ? ` · ${IMPACT[tk.impact] ? t(IMPACT[tk.impact]) : tk.impact}` : ""}</span>
                  <span className={styles.status} data-status={status}>{t(STATUS[status])}</span>
                </div>
                <p className={styles.text}>{tk.description}</p>
                {tk.expected && <p className={styles.expected}><strong>{t("report.expected")}</strong> {tk.expected}</p>}
                {/* On "My reports" the reporter is the reader, so only someone else is named; the assignee shows once there is one. */}
                <div className={styles.meta}>
                  {when(tk.createdAt)}
                  {tk.openedBy ? <>{" · "}{t("report.createdBy", { who: personLabel(tk.openedBy) })}</> : null}
                  {tk.assignee ? <>{" · "}<span className={styles.assignee}>{t("report.assignedTo", { who: personLabel(tk.assignee) })}</span></> : null}
                </div>
                {tk.hasScreenshot && screenshotBase ? (
                  <a href={`${screenshotBase}/${tk.id}/screenshot`} target="_blank" rel="noreferrer" className={styles.shotLink}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- served by our own route, behind the session */}
                    <img src={`${screenshotBase}/${tk.id}/screenshot`} alt={t("report.shotSentWith", { label: ticketLabel(tk.number) })} className={styles.shot} loading="lazy" />
                  </a>
                ) : null}
                {tk.replies.length > 0 && (
                  <ol className={styles.replies}>
                    {tk.replies.map((r) => (
                      <li key={r.id} className={styles.reply}>
                        <div className={styles.replyHead}>{t("report.replyFrom")} · {when(r.createdAt)}</div>
                        <p className={styles.replyText}>{r.body}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            );
          })}
        </ol>
      )}
      </SectionCard>
    </section>
  );
}
