// "Also tell me in" on a person's own profile (Paper "Notifications · interactions" 5; Kevin, 4 Dec 2026): three rows - someone asks you
// something, your idea moves a step, comments in Explore - each with a Teams and an Email switch. The bell always has everything. A switch is
// one NotifyPreference row `via:<channel>:<row>` through setNotifyPrefAction (features/notify/rows.ts). "Someone asks you something" holds
// duties (D8): they may move between Teams and mail but not go quiet, so its last channel cannot be switched off.
"use client";

import { useEffect, useState, useTransition } from "react";
import { NOTICE_ROWS, viaKey, type NoticeRow } from "@/features/notify/rows";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { setNotifyPrefAction } from "@/server/actions/notify";
import { myTeamsReachableAction } from "@/server/actions/settings/notifications";
import { Banner, Fold } from "@/components/ui/elements";
import styles from "./NotifySettings.module.css";

const LABEL: Record<NoticeRow, MessageKey> = {
  asks: "profile.noticeAsks",
  moves: "profile.noticeMoves",
  explore: "profile.noticeExplore",
};

/** `teamsReachable`: Teams is on for the company and the person has a chat with the bot. When the page does not say, it is asked once. */
export function NotifySettings({ slug, prefs, teamsReachable }: { slug: string; prefs: { template: string; on: boolean }[]; teamsReachable?: boolean }) {
  const t = useT();
  const [rows, setRows] = useState(prefs);
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (teamsReachable !== undefined) return;
    let live = true;
    myTeamsReachableAction(slug).then((ok) => { if (live) setAsked(ok); }, () => undefined);
    return () => { live = false; };
  }, [slug, teamsReachable]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const teams = teamsReachable ?? asked;

  // Without a choice a row keeps today's delivery: Teams where it reaches the person, else mail.
  const on = (channel: "teams" | "mail", row: NoticeRow): boolean => {
    const stored = rows.find((r) => r.template === viaKey(channel, row))?.on;
    return stored ?? (channel === "teams" ? teams : !teams);
  };
  const set = (channel: "teams" | "mail", row: NoticeRow, value: boolean) => {
    setError(null);
    start(async () => {
      const template = viaKey(channel, row);
      const res = await setNotifyPrefAction(slug, template, value);
      if (!res.ok) { setError(t("profile.mailsNotSaved")); return; }
      setRows((prev) => [...prev.filter((r) => r.template !== template), { template, on: value }]);
    });
  };

  return <Fold name="mails" summary={t("profile.noticeTitle")} open={error !== null}>
    <p className={styles.intro}>{t("profile.noticeIntro")}</p>
    <div className={styles.grid} role="table" aria-label={t("profile.noticeTitle")}>
      <div className={styles.head} role="row">
        <span role="columnheader" />
        <span role="columnheader" className={styles.col}>{t("profile.noticeTeams")}</span>
        <span role="columnheader" className={styles.col}>{t("profile.noticeMail")}</span>
      </div>
      {NOTICE_ROWS.map((row) => {
        const viaTeams = teams && on("teams", row), viaMail = on("mail", row);
        // A duty may move, never go quiet: the last channel of "asks" stays on.
        const lastOfDuty = (channel: "teams" | "mail") => row === "asks" && (channel === "teams" ? viaTeams && !viaMail : viaMail && !viaTeams);
        return (
          <div key={row} className={styles.line} role="row" data-testid={`profile-notice-${row}`}>
            <span role="rowheader">{t(LABEL[row])}</span>
            <span role="cell" className={styles.col}>
              <input type="checkbox" role="switch" className={styles.switch} aria-label={`${t(LABEL[row])} · ${t("profile.noticeTeams")}`}
                checked={viaTeams} disabled={pending || !teams || lastOfDuty("teams")} onChange={() => set("teams", row, !viaTeams)} />
            </span>
            <span role="cell" className={styles.col}>
              <input type="checkbox" role="switch" className={styles.switch} aria-label={`${t(LABEL[row])} · ${t("profile.noticeMail")}`}
                checked={viaMail} disabled={pending || lastOfDuty("mail")} onChange={() => set("mail", row, !viaMail)} />
            </span>
          </div>
        );
      })}
    </div>
    {!teams && <p className={styles.note}>{t("profile.noticeNoTeams")}</p>}
    {error ? <Banner tone="error">{error}</Banner> : null}
  </Fold>;
}
