"use client";
// One case, seen from three sides: its history as a timeline built from the event log.
// Open to whoever may see it in their lists or has it on their desk (derive.canOpen): an employee
// only their own, a lead their people's and their desk, a manager everything.
// Its parts in Case*.tsx next to it: the quote, the desks, the tiles, Your move, What happened, the lightbox.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAct, useLook, useShell } from "@/components/workspace/contexts";
import { canOpen } from "@/components/dashboard/derive";
import { useT } from "@/i18n/client";
import { translate } from "@/i18n";
import { reasonTone, statusTone } from "@/components/dashboard/shared/primitives";
import { Fold, PageHeader, PersonFace, SectionCard } from "@/components/ui/elements";
import { AnswerPromise } from "@/components/cases/AnswerPromise";
import { CaseRelations } from "@/components/cases/CaseRelations";
import { CaseRouting } from "@/components/cases/CaseRouting";
import { seesRouting } from "@/features/cases/routing-trail";
import { ArchiveBanner, DiscussionPanel, VersionsPanel } from "@/components/dashboard/shared/CaseLoop";
import { ApprovalsBlock } from "@/components/cases/ApprovalsBlock";
import { ApproverLine } from "@/components/cases/ApproverLine";
import { CostField } from "@/components/cases/CostField";
import { ReviewBlock } from "@/components/cases/ReviewBlock";
import { roundState } from "@/features/cases/discussion";
import { isHandle } from "@/lib/utils/format";
import { projectOfCase } from "@/features/projects/selectors";
import { isOpenDraft, mayReadDraft } from "@/features/projects/views";
import { isPrivateIdea } from "@/features/cases/visibility";
import { raisedWith } from "@/features/cases/rows";
import { affectedOn, commentsOn, rescoresOn } from "@/features/cases/selectors";
import { readableComment } from "@/features/cases/notice";
import { scoreCase } from "@/features/scoring";
import { loadShots } from "@/lib/shots";
import styles from "./CaseDetailView.module.css";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { CaseDesks } from "./CaseDesks";
import { CHIP_TONE, STATUS_LABEL } from "./caseDetailTones";
import { CaseHistory } from "./CaseHistory";
import { CaseLightbox } from "./CaseLightbox";
import { CaseQuote } from "./CaseQuote";
import { CaseTiles } from "./CaseTiles";
import { CaseYourMove } from "./CaseYourMove";

/** `raiserInactive`: the server says the person who raised it by name has left; false in the demo and without a database. */
/**
 * `embedded`: drawn under the idea card on the idea's one page (/idea?id=, Kevin 16 Nov 2026). The card already shows the
 * title, the text, who raised it, the desk, the versions and the chats, so they are left out here; what stays is what only
 * this view has: the approval line, the moves, the routing, cost and the history.
 */
export function CaseDetailView({ caseId, raiserInactive = false, embedded = false }: { caseId: string; raiserInactive?: boolean; embedded?: boolean }) {
  const look = useLook();
  const { S, log, href, ready, f, me, role, tenant, flag } = look;
  const act = useAct();
  const { showToast } = useShell();
  const router = useRouter();
  const t = useT();
  const [note, setNote] = useState("");
  const [big, setBig] = useState<number | null>(null); // index of the screenshot shown full size
  if (!ready) return embedded ? null : <PageSkeleton kind="detail" />;
  const c = S.cases.find((x) => x.id === caseId);
  // Someone else's case reads exactly like a missing one - the title is not leaked either way.
  if (!c || !canOpen(look, c)) {
    if (embedded) return null;
    return (
      <div className={styles.page}>
        <PageHeader title={t("dashboard.detailNoCase")} lede={t("dashboard.detailNoCaseSub", { id: caseId })} />
        <SectionCard name="no-case">
          <Link href={href("/")} className={`${styles.soft} ${styles.alone}`}>{t("dashboard.detailBackHome")}</Link>
        </SectionCard>
      </div>
    );
  }
  const P = look.seed.promiseDays;
  const extra = raisedWith(c);
  const shots = loadShots(tenant.slug, c.id); // whatever this browser kept when the case was raised
  const mine = me.userId !== null && c.fromUserId === me.userId;
  const affected = affectedOn(log, c.id), comments = commentsOn(log, c.id).map((m) => readableComment(m, t));
  const standing = [...extra.affected, ...affected.map((a) => a.name).filter((n) => !extra.affected.includes(n))];
  const reasons = affected.filter((a) => a.why); // leads say why it hits their team
  // The score as the dashboard scores it, re-evaluated with every piece of new information posted since.
  const updates = rescoresOn(log, c.id);
  const score = scoreCase({ ...c, affected: standing.length, evidence: extra.attachments, updates: updates.length }, look.seed.promiseDays, t);
  // Every desk it has been on, in order; the last one is where it is now.
  const chain = [c.handed.length ? c.handed[0].from : c.assignee, ...c.handed.map((h) => h.to)];
  if (c.escalated) chain.push(c.escalated.to);
  // Back: where the visitor came from when it was inside the app, otherwise the dashboard.
  const back = () => { if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) router.back(); else router.push(href(flag("projects") ? "/inbox" : "/overview")); };
  const share = async () => {
    try { await navigator.clipboard.writeText(window.location.href); showToast(t("dashboard.detailLinkCopied")); }
    catch { showToast(window.location.href); }
  };
  const sendNote = () => { const text = note.trim(); if (!text) return; act.comment(c.id, text); setNote(""); };
  const rs = roundState(c, S.rules, S.day);
  const clock = c.status === "asked" ? t("dashboard.detailClockPaused", { n: c.clock })
    : c.status === "discussion" && rs ? (rs.ready ? t("dashboard.evReadyToDecide") : t("dashboard.detailRound", { round: rs.round, of: rs.of, tail: rs.late ? t("dashboard.detailCheckinLate", { n: -rs.left }) : t("dashboard.detailCheckinOn", { date: f(rs.dueDay) }) }))
      : c.open ? (c.overdue ? t("dashboard.detailPastPromise", { n: c.clock - P }) : t("dashboard.detailLeftPromise", { n: P - c.clock })) : t("dashboard.detailAnsweredIn", { n: c.clock });
  // Archived and a project: read-only here, the conversation goes on at the project.
  const accepted = c.archived && flag("projects") ? projectOfCase(S, c) : undefined;
  // A draft is for the people on it, the holder of its escalated seat and (unless the idea is private) managers: anyone else gets the
  // banner's "being set up" line and no link here, and no comment box either, since the conversation goes on at the draft.
  const hiddenDraft = accepted !== undefined && isOpenDraft(accepted)
    && !mayReadDraft(accepted, { role, userId: look.actorUserId }, S.cases.some((x) => accepted.sources.includes(x.id) && isPrivateIdea(x)));
  const project = hiddenDraft ? undefined : accepted;
  const talk = flag("discussion");

  return (
    <>
    <div className={styles.page} data-embedded={embedded || undefined}>
    {!embedded && <button type="button" className={styles.back} onClick={back}>← {t("common.back")}</button>}
    {!embedded && <PageHeader
      title={c.title}
      lede={`${t(c.kind === "idea" ? "dashboard.detailIdea" : "dashboard.detailProblem")} · ${c.id}`}
      action={<button type="button" className={styles.soft} onClick={share}>{t("dashboard.detailCopyLink")}</button>}
    />}
    {flag("projects") && <ArchiveBanner c={c} quiet={embedded} />}
    <div className={styles.split}>
      <div className={styles.stack}>
      <SectionCard name="case">
        {/* A withdrawn idea promises no answer any more. Embedded, the card's head names the desk and the promise; the full
            promise waits under Details with the routing (DESIGN_RULES §9). */}
        {!embedded && seesRouting(c, me, role) && !c.withdrawn && <AnswerPromise c={c} />}
        {/* Embedded, the card names the raiser; a raiser who has left is marked here, as the quote did. */}
        {embedded && raiserInactive && !isHandle(c.from) && <div className={styles.quoteBy}><PersonFace name={c.from} size="sm" /> {c.from} <span className={styles.inactive} data-testid="raiser-inactive">({t("caseSee.inactive")})</span></div>}
        {!embedded && <div className={styles.meta}>
          <span className={styles.chip} data-tone={CHIP_TONE[statusTone(translate("en", STATUS_LABEL[c.status]))]}>{t(STATUS_LABEL[c.status])}</span>
          <span className={styles.chip} data-tone={CHIP_TONE[reasonTone(c.reason)]}>{c.reason}</span>
          <span className={styles.small}>{t("dashboard.detailRaised", { date: f(c.raisedDay), clock })}</span>
        </div>}
        {!embedded && <CaseQuote c={c} raiserInactive={raiserInactive} attachments={extra.attachments} shots={shots} onOpenShot={setBig} />}
        {!embedded && <CaseRelations c={c} />}
        {!embedded && <CaseDesks chain={chain} escalated={!!c.escalated} />}
        {!embedded && seesRouting(c, me, role) && <CaseRouting c={c} />}
        <ReviewBlock c={c} />
        {!embedded && <CostField c={c} />}
        <ApproverLine c={c} />
        <ApprovalsBlock c={c} />
        {/* Embedded (the idea's one page): only the moves stay open; what was promised, how it was routed, its cost and its links are one
            folded line (DESIGN_RULES §9, Kevin 7 Dec 2026: the main text open, everything extra closed). */}
        {embedded && (
          <Fold summary={t("dashboard.detailDetails")} name="idea-details">
            {seesRouting(c, me, role) && !c.withdrawn && <AnswerPromise c={c} />}
            <CaseRelations c={c} />
            {seesRouting(c, me, role) && <CaseRouting c={c} />}
            <CostField c={c} />
          </Fold>
        )}
        {!embedded && <CaseTiles c={c} />}
      </SectionCard>
      {talk && <DiscussionPanel c={c} />}
      {/* Embedded, the versions are in History with Compare; the panel stays for a discussion, where a new version is the raiser's move. */}
      {(!embedded || c.discussion !== null) && <VersionsPanel c={c} mine={mine} />}
      </div>

      <div className={styles.stack}>
      {/* The moves are "Your move" beside the idea (components/cases/IdeaMove). Embedded, this card is who stands behind it and what was
          corrected, drawn only when there is any (DESIGN_RULES §1, §9): the score is in the idea's AI view, the project in "Your move". */}
      {(!embedded || updates.length > 0 || standing.length > 0 || reasons.length > 0) && (
        <CaseYourMove c={c} embedded={embedded} mine={mine} score={score} updates={updates} standing={standing} reasons={reasons} comments={comments}
          project={project} hiddenDraft={hiddenDraft} note={note} setNote={setNote} sendNote={sendNote} />
      )}

      {/* What happened: one line that opens (DESIGN_RULES §9), its last day beside it. Embedded beside an idea, History in the column next to
          it says the same (components/cases/IdeaSide), so it is left out there: one fact once. */}
      {!embedded && <CaseHistory c={c} />}
      </div>
    </div>
    </div>
    {big !== null && shots[big] && <CaseLightbox shots={shots} big={big} setBig={setBig} />}
    </>
  );
}
