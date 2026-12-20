"use client";
// The bug icon (docs/plans/2026-09-27_platform.md, "Tickets"). Click: the screenshot is taken FIRST, of the page
// as it is, then the dialog opens with it as a preview. The person says what happened; the page,
// browser, the last pages visited, recent errors and failed requests come along on their own. Send stores it in this stack
// (server/actions/tickets.ts) and hands it to the NextUp team.
import { useT } from "@/i18n/client";
import type { ReportResult } from "@/server/actions/tickets";
import { ReportForm } from "./ReportForm";
import { ReportSent } from "./ReportSent";
import { useReport } from "./useReport";
import styles from "./ReportButton.module.css";

type Props = {
  submit: (input: unknown) => Promise<ReportResult>;
  /** Where the person follows their reports, or null (e.g. /admin has no "My reports"). */
  reportsHref: string | null;
  /** Demo stacks: ask who of us opened it and who should take it. Never on a real company's stack. */
  team?: boolean;
  /** The company's screenshot switch (GDP D17). Omitted (the console): screenshots stay on. */
  screenshotsAllowed?: () => Promise<boolean>;
};

export function ReportButton({ submit, reportsHref, team = false, screenshotsAllowed }: Props) {
  const t = useT();
  const report = useReport({ submit, team, screenshotsAllowed });
  const { open, capturing, sent, close, begin } = report;

  return (
    <div data-report-ui="">
      <button
        type="button"
        className={styles.fab}
        onClick={begin}
        disabled={capturing}
        aria-label={t("report.fabLabel")}
        title={t("report.fabTitle")}
      >
        <BugIcon />
      </button>

      {open && (
        <>
          <div className={styles.backdrop} onClick={close} />
          <div className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby="report-title">
            {sent ? (
              <ReportSent sent={sent} reportsHref={reportsHref} close={close} />
            ) : (
              <ReportForm report={report} team={team} askedShots={!!screenshotsAllowed} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function BugIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 7.5a4 4 0 0 1 8 0" />
      <rect x="7" y="7.5" width="10" height="11" rx="5" />
      <path d="M12 11v7.5M3.5 9.5 7 11M20.5 9.5 17 11M3 14.5h4M21 14.5h-4M4 19.5l3.3-2.2M20 19.5l-3.3-2.2M9.5 4.5 8 3M14.5 4.5 16 3" />
    </svg>
  );
}
