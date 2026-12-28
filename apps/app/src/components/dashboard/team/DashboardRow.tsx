"use client";
// One row of the dashboard table (DashboardView): what it is, how long open, which step, whose desk, its status.
import { useWorkspace } from "@/components/workspace/contexts";
import { useT } from "@/i18n/client";
import { faceInitials } from "@/lib/utils/format";
import { overviewStepLabels, type DashRow, type OverviewStatus } from "@/features/cases/rows";
import { deskLabel, openSince } from "@/features/overview/rows";
import { formatDate } from "@/i18n/format";
import s from "./Overview.module.css";
import { avatarTone } from "@/lib/avatar";
import { DeptChip, PersonFace } from "@/components/ui/elements";
import { deskNameOf, deskSubOf, running, statusLabel, stepLabel } from "./dashboardList";

type Props = { r: DashRow; i: number; st: OverviewStatus; phone: boolean; pick: (id: string) => void };

export function DashboardRow({ r, i, st, phone, pick }: Props) {
  const t = useT();
  const { seed, D, log, locale } = useWorkspace();
  const P = seed.promiseDays;
  const cs = D.cases.find((k) => k.id === r.id) ?? null;
  const desk = cs ? deskLabel(cs, seed.seats, seed.roles ?? []) : { role: null, names: [], more: 0, escalation: null };
  const deskName = deskNameOf(t, desk), deskSub = deskSubOf(t, desk);
  const os = cs ? openSince(cs, log.day, seed.clock) : { date: null, days: r.openDays, pastPromise: 0 };
  const late = r.open && r.overdue;
  const badgeTone = st === "move" ? "move" : st === "replied" ? "replied" : undefined;
  const days = running(r) ? r.openDays : r.clock;
  // Past the promise, the cell says only how far past it is: the days open would repeat the same clock.
  const whenMain = late ? (os.date ? t("overview.pastPromise", { count: os.pastPromise }) : t("team.dashPastPromise"))
    : os.date ? t("overview.workdays", { count: days }) : t("team.dashDaysShort", { n: days });
  const whenSub = !running(r) ? t("team.dashAnswered")
    : late ? null
    : r.paused ? t("team.dashClockPaused")
    : os.date ? t("overview.sinceDate", { date: formatDate(locale, new Date(os.date + "T12:00:00Z"), "dayMonth") })
    : t("team.dashDaysLeft", { n: P - r.clock });
  // A phone gets the inbox's list row: the desk's role as the avatar, the title and two quiet lines,
  // days open and the status on the right. The steps and roles live in the opened case.
  if (phone) return (
    <div className={s.mRow} role="row" tabIndex={0} onClick={() => pick(r.id)} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) pick(r.id); }}>
      <span className={s.mAvatar} data-avatar={avatarTone(deskName)} aria-hidden="true">{faceInitials(deskName)}</span>
      <span className={s.mBody}>
        <span className={s.mMain} role="cell">
          <span className={s.mTitle}>{r.title}</span>
          <span className={s.mWho}>{deskName}<span className={s.mMute}> · {stepLabel(t, r.step)}</span></span>
          <span className={s.mSub}>{r.mine ? null : r.from + " · "}{r.fromDept ? <DeptChip name={r.fromDept} /> : null}</span>
        </span>
        <span className={s.mRight} role="cell">
          <span className={s.mWhen} data-tone={late ? "late" : undefined}>{!running(r) ? t("team.dashAnswered") : late ? t("team.dashPastPromise") : t("team.dashDaysOpen", { n: r.openDays })}</span>
          <span className={s.badge} data-tone={badgeTone}>{statusLabel(t, r, st)}</span>
        </span>
      </span>
    </div>
  );
  return (
    <div className={s.ideaRow} role="row" tabIndex={0} onClick={() => pick(r.id)} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) pick(r.id); }} style={{ animationDelay: Math.min(i, 12) * 55 + "ms" }}>
      <div className={s.titleCell} role="cell">
        <span className={s.title}>{r.title}</span>
        <div className={s.metaRow}><span className={s.dept}>{r.mine ? null : r.from + " · "}{r.fromDept ? <DeptChip name={r.fromDept} /> : null}</span></div>
      </div>
      <div className={s.dateCell} role="cell" data-tone={late ? "late" : !running(r) ? "done" : undefined}>
        <span className={s.wait}>{whenMain}</span>
        {whenSub && <span className={s.waitSub}>{whenSub}</span>}
      </div>
      <div className={s.scoreNote} role="cell">
        <span className={s.stage}>{stepLabel(t, r.step)}</span>
        <div className={s.stepBars}>
          {overviewStepLabels().map((x, k) => <span key={x} className={s.span} data-tone={k < r.step ? "done" : k === r.step ? "now" : undefined} />)}
        </div>
      </div>
      <div className={s.onProfile} role="cell">
        <PersonFace name={deskName} size="sm" />
        <span className={s.fileText}>
          <span className={s.desk}>{deskName}</span>
          {deskSub && <span className={s.role}>{deskSub}</span>}
          {desk.escalation && <span className={s.deskEsc}>{t("overview.deskMoved", { role: desk.escalation })}</span>}
        </span>
      </div>
      <div className={s.statusCell} role="cell"><span className={s.badge} data-tone={badgeTone}>{statusLabel(t, r, st)}</span></div>
    </div>
  );
}
