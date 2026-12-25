"use client";
// TEAM MEMBER: what happened to what I sent. One card per problem or idea this person raised
// (or co-signed): where it is on the four steps, who has it, the date they owe an answer, what
// they said, and what it changed once it went live. Every sentence is built from the case by
// mineRow() / cosignRow() - nothing here is estimated or stored.
import Link from "next/link";
import { useLook, useShell } from "@/components/workspace/contexts";
import { useT } from "@/i18n/client";
import type { MessageKey, T } from "@/i18n";
import { askedForView, mineRows } from "@/components/dashboard/derive";
import { statusTone, type Tone } from "@/components/dashboard/shared/primitives";
import { PageHeader, SectionCard } from "@/components/ui/elements";
import { useCaseNames } from "@/components/workspace/useCaseNames";
import { answerPromise } from "@/features/cases/promise";
import { owedLine, promiseText } from "@/features/cases/promise-text";
import { followHref, mayFollow } from "@/features/cases/links";
import { journeyOf } from "@/features/cases/journey";
import { journeySteps } from "@/features/cases/mine/journey-steps";
import { projectOfCase } from "@/features/projects/selectors";
import { roundState } from "@/features/cases/discussion";
import type { ReducedCase } from "@/features/cases/reducer";
import type { MineRow, MineStatus } from "@/features/cases/mine/row";
import styles from "./SentView.module.css";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { ideaPath } from "@/features/ideas/page-path";

// The four steps in the words an employee uses, not the system's.
const STEP_LABEL: Record<string, MessageKey> = {
  "Sent": "team.sentStepSent", "Read by a human": "team.sentStepRead", "Decided": "team.sentStepAnswered", "Shipped": "team.sentStepLive",
};
// Status pill in plain words. Idea statuses (Awaiting decision, In trial, ...) already read fine.
const STATUS_LABEL: Partial<Record<MineStatus, MessageKey>> = {
  Sent: "team.sentStatusSent", Approved: "team.sentStatusApproved", Declined: "team.sentStatusDeclined",
  Building: "team.sentStatusBuilding", Shipped: "team.sentStatusShipped",
  "Question for you": "team.sentStatusQuestion", "Awaiting decision": "team.sentStatusAwaiting", "In trial": "team.sentStatusTrial",
  "In discussion": "team.sentStatusDiscussion",
  Planning: "team.sentStatusPlanning", "In progress": "team.sentStatusInProgress", Done: "team.sentStatusDone",
  Measured: "team.sentStatusMeasured", Recognised: "team.sentStatusRecognised", Stopped: "team.sentStatusStopped",
  Withdrawn: "team.sentStatusWithdrawn", Merged: "caseSee.statusMerged",
};
// The second half of the life: still moving is the accent, a result is green, the rest stays quiet.
const LIFE_TONE: Partial<Record<MineStatus, Tone>> = {
  "In discussion": "accent", Planning: "ok", "In progress": "ok", Done: "ok", Measured: "ink", Recognised: "ink",
  Stopped: "ghost", Withdrawn: "ghost", Merged: "ghost",
};

// The status chip in a soft tint: still waiting is amber, a result is green, the rest stays grey.
const CHIP_TONE: Record<Tone, "amber" | "green" | "grey"> = {
  accent: "amber", ink: "green", ok: "green", grey: "grey", soft: "grey", ghost: "grey", none: "grey", purple: "grey",
};

// Still on someone's desk. Keyed objects, so the status names stay data and not text.
const WAITING: Partial<Record<MineStatus, true>> = { Sent: true, "Question for you": true, "Awaiting decision": true, "In discussion": true };
const TRIAL: Partial<Record<MineStatus, true>> = { "In trial": true };
const TALK: Partial<Record<MineStatus, true>> = { "In discussion": true };

/** The cases this one follows up on and those that follow it, by title; one whose title the viewer cannot read is left out. */
function linkedCases(c: ReducedCase, titleOf: (id: string) => string | null, t: T): { id: string; text: string }[] {
  const link = (id: string, key: "caseSee.followsUp" | "caseSee.followedBy") => {
    const title = titleOf(id);
    return title === null ? [] : [{ id, text: t(key, { title }) }];
  };
  return [...(c.follows !== null ? link(c.follows, "caseSee.followsUp") : []), ...c.followedBy.flatMap((id) => link(id, "caseSee.followedBy"))];
}

export function SentView() {
  const t = useT();
  const look = useLook();
  const { seed, S, ready, href, f, flag, me, locale } = look;
  const { openSheet } = useShell();
  const label = (map: Partial<Record<string, MessageKey>>, k: string) => { const key = map[k]; return key ? t(key) : k; };
  const names = useCaseNames();
  if (!ready) return <PageSkeleton kind="list" />;

  const P = seed.promiseDays;
  const mine = mineRows(look);
  const asked = askedForView(look);
  const waiting = mine.filter((m) => WAITING[m.status]).length;
  const live = mine.filter((m) => m.status === "Shipped").length;
  const answered = mine.length - waiting;
  // Only the parts above 0: "2 waiting", not "2 waiting · 0 answered · 0 live".
  const summary = [
    waiting ? t("team.sentWaiting", { n: waiting }) : "", answered ? t("team.sentAnswered", { n: answered }) : "", live ? t("team.sentLive", { n: live }) : "",
  ].filter(Boolean).join(" · ");
  const changed = (m: MineRow) => m.status === "Shipped" || m.status === "Measured" || m.status === "Recognised"; // a result is in
  const hasOutcome = (m: MineRow) => changed(m) || m.status === "Building" || !!TRIAL[m.status];

  return (
    <div className={styles.page}>
      <PageHeader title={t("team.sentTitle")} lede={mine.length ? summary : t("team.sentNothingSent")} />

      {/* The promise, once, in one breath - this is the page every employee opens to check it is kept. */}
      <SectionCard name="promise">
        <p className={styles.promise}>{t("team.sentPromise", { days: P })}</p>
      </SectionCard>

      {/* Discussions someone invited this person into: their view is asked before a decision. */}
      {asked.length > 0 && (
        <section aria-label={t("team.sentAskedView")}>
          <SectionCard title={t("team.sentAskedView")} name="asked">
            <div className={styles.askedList}>
              {asked.map((c) => {
                const rs = roundState(c, S.rules, S.day);
                const round = rs && (rs.ready ? t("team.sentReadyToDecide") : t("team.sentRound", { round: rs.round, of: rs.of, date: f(rs.dueDay) }));
                return (
                  <Link key={c.id} href={href(ideaPath(c.id))} className={styles.askedRow}>
                    <span className={styles.askedCase}>{c.title}</span>
                    <span className={styles.askedMeta}>{t("team.sentAskedMeta", { who: c.discussion?.by ?? "", state: round ?? "" })}</span>
                  </Link>
                );
              })}
            </div>
          </SectionCard>
        </section>
      )}

      {mine.length === 0 && (
        <SectionCard name="empty">
          <div className={styles.empty}>
            <div className={styles.emptyTitle}>{t("team.sentEmptyTitle")}</div>
            <Link href={href("/raise")} className={styles.emptyLink}>{t("team.sentRaiseLink")}</Link>
          </div>
        </SectionCard>
      )}

      <div className={styles.cards}>
        {mine.map((m) => {
          // My own case, with the rest of its journey: the track, the cases it follows or is followed by, the one it was merged into.
          const c = m.kind === "case" ? S.cases.find((x) => x.id === m.id) : undefined;
          const titleOf = (id: string) => S.cases.find((x) => x.id === id)?.title ?? null;
          const stages = {
            discussion: flag("discussion"), projects: flag("projects"), today: S.day, seats: S.seats, councils: S.approvals.councils,
          };
          // An old seed case that went straight to a build keeps its four steps; every other case draws its journey.
          const track = c && !c.building && !c.shipped
            ? journeySteps(journeyOf(c, projectOfCase(S, c) ?? null, stages), f, { roleTitle: names.roleTitle, caseTitle: titleOf }, locale)
            : m.steps;
          const merged = c?.merged ? titleOf(c.merged.into) : null;
          const clock = c?.merged ? t("caseSee.mergedInto", { title: merged ?? c.merged.into }) : m.clock;
          const linked = c ? linkedCases(c, titleOf, t) : [];
          return (
          <article key={m.kind + m.id} aria-label={m.title}>
          <SectionCard title={m.title} hint={m.submitted} name={m.id}
            action={<span className={styles.chip} data-tone={CHIP_TONE[LIFE_TONE[m.status] ?? statusTone(m.status)]}>{label(STATUS_LABEL, m.status)}</span>}>
            <ol className={styles.steps} aria-label={t("team.sentProgress")} data-long={track.length > 4 ? "true" : undefined}>
              {track.map((s, i) => (
                <li key={i + s.label} className={styles.step} data-tone={s.tone}>
                  <span className={styles.stepBar} />
                  <span className={styles.stepLabel}>{label(STEP_LABEL, s.label)}</span>
                  <span className={styles.stepWhen}>{s.when}</span>
                </li>
              ))}
            </ol>

            {/* Where it stands right now, in one sentence; then what the other side actually said. */}
            {(() => {
              const c = S.cases.find((x) => x.id === m.id);
              if (m.kind !== "case" || !c) return null;
              const p = answerPromise(c, { today: S.day, clock: seed.clock });
              const pn = {
                holderRole: names.roleTitle(p.holderRoleId), holderPeople: names.peopleOf(p.holderRoleId, p.holderSeatId),
                escalatedRole: p.escalatedRoleId ? names.roleTitle(p.escalatedRoleId) : null, date: f, today: S.day,
              };
              const text = promiseText(p, pn, t);
              return (
                <p className={styles.sub} data-testid="sent-promise">
                  {t("loopCase.withLabel")} · {text.with}<br />
                  {owedLine(p, pn, t)}{text.note ? " · " + text.note : ""}
                </p>
              );
            })()}
            <p className={styles.now} data-overdue={m.overdue ? "true" : undefined}>{clock}</p>
            <div className={styles.reply}>
              <p className={styles.replyText}>{m.reply}</p>
              <p className={styles.replyBy}>{m.replyBy}</p>
            </div>
            {(linked.length > 0 || (c && mayFollow(c, me.userId))) && (
              <ul className={styles.links} data-testid="sent-links">
                {linked.map((l) => <li key={l.id}><Link href={href(ideaPath(l.id))} className={styles.link}>{l.text}</Link></li>)}
                {c && mayFollow(c, me.userId) && (
                  <li><Link href={href(followHref(c.id))} className={styles.link} data-testid="sent-start-better">{t("caseSee.startBetter")}</Link></li>
                )}
              </ul>
            )}

            {hasOutcome(m) && (
              <p className={styles.outcome}>
                <span className={styles.outcomeL}>{changed(m) ? t("team.sentWhatChanged") : t("team.sentWhatShouldChange")}</span>
                <strong className={styles.outcomeV}>{m.outcome}</strong>
                <span className={styles.outcomeNote}>{m.outcomeNote}</span>
              </p>
            )}

            <div className={styles.foot}>
              {m.canReply && (
                <button type="button" className={styles.answer} onClick={() => openSheet("reply", m.id)}>{t("team.sentAnswer", { who: m.replyTo })}</button>
              )}
              {!!TALK[m.status] && <Link href={href(ideaPath(m.id))} className={styles.more}>{t("team.sentRevise")}</Link>}
              {m.project && <Link href={href("/projects/" + m.project.id)} className={styles.more}>{m.project.label} {m.project.title} &rarr;</Link>}
              {m.kind === "case" && <Link href={href(ideaPath(m.id))} className={styles.more}>{t("team.sentHistory")}</Link>}
            </div>
          </SectionCard>
          </article>
          );
        })}
      </div>
    </div>
  );
}
