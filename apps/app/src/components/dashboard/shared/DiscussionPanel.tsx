"use client";
import { useState } from "react";
import { useAct, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { useT } from "@/i18n/client";
import { caseActions } from "@/features/cases/case-actions";
import { roundState } from "@/features/cases/discussion";
import type { ReducedCase } from "@/features/cases/reducer";
import { onDeskOf } from "@/features/cases/selectors";
import { PersonFace, SectionCard } from "@/components/ui/elements";
import styles from "./CaseLoop.module.css";

// Who is in, where the rounds stand, and every check-in with what it left open.
export function DiscussionPanel({ c }: { c: ReducedCase }) {
  const { S, f } = useWorkspace();
  const { role, me } = useViewer();
  const act = useAct();
  const { openSheet } = useShell();
  const t = useT();
  const [leaving, setLeaving] = useState(false);
  const [leaveWhy, setLeaveWhy] = useState("");
  const d = c.discussion;
  const rs = roundState(c, S.rules, S.day);
  if (!d || !rs) return null;
  const live = c.status === "discussion";
  const holder = live && (role === "manager" || onDeskOf(c, me));
  const people = [c.from, ...d.invited];
  const tail = rs.late ? t("dashboard.loopCheckinLate", { n: -rs.left }) : t("dashboard.loopNextCheckin", { date: f(rs.dueDay) });
  return (
    <section aria-label={t("dashboard.loopDiscussion")}>
    <SectionCard title={t("dashboard.loopDiscussion")} name="discussion" action={live ? (
      <span className={styles.round} data-late={!rs.ready && rs.late ? "true" : undefined}>
        {rs.ready ? t("dashboard.loopReadyToDecide") : t("dashboard.loopRound", { round: rs.round, of: rs.of, tail })}
      </span>
    ) : undefined}>
      {d.missing && <p className={styles.missing}><span className={styles.k}>{t("dashboard.loopMissing")}</span>{d.missing}</p>}
      <div className={styles.people}>
        {people.map((n, i) => (
          <span key={n} className={styles.who}>
            <PersonFace name={n} size="sm" />{n}{i === 0 && <span className={styles.whoNote}>{t("dashboard.loopRaisedIt")}</span>}
          </span>
        ))}
      </div>
      <span className={styles.small}>{t("dashboard.loopStartedBy", { by: d.by, date: f(d.startedDay), n: S.rules.discussEveryDays, rounds: rs.of })}</span>
      {d.rounds.length > 0 && (
        <ol className={styles.checkins}>
          {d.rounds.map((r) => (
            <li key={r.round} className={styles.checkin}>
              <div className={styles.checkinHead}>
                <span className={styles.checkinTitle}>
                  {t("dashboard.loopCheckinTitle", {
                    round: r.round, next: r.next === "decide" ? t("dashboard.loopReadyLc") : t("dashboard.loopAnotherRound"),
                  })}
                </span>
                <span className={styles.small}>{r.by} · {f(r.day)}</span>
              </div>
              {r.open.length > 0 && <div className={styles.open}>{r.open.map((o) => <span key={o} className={styles.openTag}>{o}</span>)}</div>}
              {r.note && <p className={styles.note}>{r.note}</p>}
            </li>
          ))}
        </ol>
      )}
      {live && caseActions(c, me, role, S).declineInvite && (
        <div className={styles.actions}>
          {!leaving ? (
            <button type="button" className={styles.soft} data-testid="discussion-not-for-me" onClick={() => setLeaving(true)}>
              {t("loopCase.notForMe")}
            </button>
          ) : (
            <>
              <input className={styles.field} value={leaveWhy} onChange={(e) => setLeaveWhy(e.target.value)} maxLength={300}
                aria-label={t("loopCase.notForMeWhy")} placeholder={t("loopCase.notForMeWhy")} autoFocus />
              <button type="button" className={styles.primary} data-testid="discussion-not-for-me-send"
                onClick={() => { act.declineInvite(c.id, leaveWhy.trim() || undefined); setLeaving(false); setLeaveWhy(""); }}>
                {t("loopCase.notForMeSend")}
              </button>
              <button type="button" className={styles.soft} onClick={() => setLeaving(false)}>{t("common.cancel")}</button>
            </>
          )}
        </div>
      )}
      {holder && (
        <div className={styles.actions}>
          {!rs.ready && <button type="button" className={styles.primary} onClick={() => openSheet("checkin", c.id)}>{t("dashboard.loopCheckIn")}</button>}
          <button type="button" className={styles.soft} onClick={() => openSheet("invite", c.id)}>{t("dashboard.loopInviteMore")}</button>
        </div>
      )}
    </SectionCard>
    </section>
  );
}
