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
import { isHandle } from "@/lib/utils/format";
import type { ReducedCase } from "@/features/cases/reducer";
import { loadShots, type Shot } from "@/lib/shots";
import styles from "./CaseDetailView.module.css";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { CaseDesks } from "./CaseDesks";
import { caseFacts, clockText } from "./caseDetailFacts";
import { CHIP_TONE, STATUS_LABEL } from "./caseDetailTones";
import { CaseHistory } from "./CaseHistory";
import { CaseLightbox } from "./CaseLightbox";
import { CaseQuote } from "./CaseQuote";
import { CaseTiles } from "./CaseTiles";
import { CaseYourMove } from "./CaseYourMove";

/** Someone else's case reads exactly like a missing one - the title is not leaked either way. */
function NoCase({ caseId }: { caseId: string }) {
  const { href } = useLook();
  const t = useT();
  return (
    <div className={styles.page}>
      <PageHeader title={t("dashboard.detailNoCase")} lede={t("dashboard.detailNoCaseSub", { id: caseId })} />
      <SectionCard name="no-case">
        <Link href={href("/")} className={`${styles.soft} ${styles.alone}`}>{t("dashboard.detailBackHome")}</Link>
      </SectionCard>
    </div>
  );
}

/** Above the case on its own page: back, the title with its kind and id, and the link to share it. */
function CaseHead({ c }: { c: ReducedCase }) {
  const { href, flag } = useLook();
  const { showToast } = useShell();
  const router = useRouter();
  const t = useT();
  // Back: where the visitor came from when it was inside the app, otherwise the dashboard.
  const back = () => {
    if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) router.back();
    else router.push(href(flag("projects") ? "/inbox" : "/overview"));
  };
  const share = async () => {
    try { await navigator.clipboard.writeText(window.location.href); showToast(t("dashboard.detailLinkCopied")); }
    catch { showToast(window.location.href); }
  };
  return (
    <>
      <button type="button" className={styles.back} onClick={back}>← {t("common.back")}</button>
      <PageHeader
        title={c.title}
        lede={`${t(c.kind === "idea" ? "dashboard.detailIdea" : "dashboard.detailProblem")} · ${c.id}`}
        action={<button type="button" className={styles.soft} onClick={share}>{t("dashboard.detailCopyLink")}</button>}
      />
    </>
  );
}

type CardProps = { c: ReducedCase; raiserInactive: boolean };

/** The case on its own page: what was promised, where it stands, its words, its way through the desks, the moves and its tiles. */
function FullCaseCard({ c, raiserInactive, attachments, chain, shots, onOpenShot }: CardProps & {
  attachments: number; chain: string[]; shots: Shot[]; onOpenShot: (i: number) => void;
}) {
  const look = useLook();
  const t = useT();
  const routing = seesRouting(c, look.me, look.role);
  return (
    <SectionCard name="case">
      {/* A withdrawn idea promises no answer any more. */}
      {routing && !c.withdrawn && <AnswerPromise c={c} />}
      <div className={styles.meta}>
        <span className={styles.chip} data-tone={CHIP_TONE[statusTone(translate("en", STATUS_LABEL[c.status]))]}>{t(STATUS_LABEL[c.status])}</span>
        <span className={styles.chip} data-tone={CHIP_TONE[reasonTone(c.reason)]}>{c.reason}</span>
        <span className={styles.small}>{t("dashboard.detailRaised", { date: look.f(c.raisedDay), clock: clockText(look, c, t) })}</span>
      </div>
      <CaseQuote c={c} raiserInactive={raiserInactive} attachments={attachments} shots={shots} onOpenShot={onOpenShot} />
      <CaseRelations c={c} />
      <CaseDesks chain={chain} escalated={!!c.escalated} />
      {routing && <CaseRouting c={c} />}
      <ReviewBlock c={c} />
      <CostField c={c} />
      <ApproverLine c={c} />
      <ApprovalsBlock c={c} />
      <CaseTiles c={c} />
    </SectionCard>
  );
}

/**
 * The case under the idea's card, whose head already names the desk and the promise: only the moves stay open; what was promised, how it was
 * routed, its cost and its links are one folded line (DESIGN_RULES §9, Kevin 7 Dec 2026: the main text open, everything extra closed).
 */
function EmbeddedCaseCard({ c, raiserInactive }: CardProps) {
  const { me, role } = useLook();
  const t = useT();
  const routing = seesRouting(c, me, role);
  return (
    <SectionCard name="case">
      {/* The card names the raiser; a raiser who has left is marked here, as the quote did. */}
      {raiserInactive && !isHandle(c.from) && (
        <div className={styles.quoteBy}>
          <PersonFace name={c.from} size="sm" /> {c.from}
          {" "}<span className={styles.inactive} data-testid="raiser-inactive">({t("caseSee.inactive")})</span>
        </div>
      )}
      <ReviewBlock c={c} />
      <ApproverLine c={c} />
      <ApprovalsBlock c={c} />
      <Fold summary={t("dashboard.detailDetails")} name="idea-details">
        {routing && !c.withdrawn && <AnswerPromise c={c} />}
        <CaseRelations c={c} />
        {routing && <CaseRouting c={c} />}
        <CostField c={c} />
      </Fold>
    </SectionCard>
  );
}

function OpenCase({ c, raiserInactive, embedded }: CardProps & { embedded: boolean }) {
  const look = useLook();
  const { flag, tenant } = look;
  const act = useAct();
  const t = useT();
  const [note, setNote] = useState("");
  const [big, setBig] = useState<number | null>(null); // index of the screenshot shown full size
  const { attachments, chain, mine, ...facts } = caseFacts(look, c, t);
  const shots = loadShots(tenant.slug, c.id); // whatever this browser kept when the case was raised
  const sendNote = () => { const text = note.trim(); if (!text) return; act.comment(c.id, text); setNote(""); };
  // The moves are "Your move" beside the idea (components/cases/IdeaMove). Embedded, this card is who stands behind it and what was
  // corrected, drawn only when there is any (DESIGN_RULES §1, §9): the score is in the idea's AI view, the project in "Your move".
  const standsBehind = [facts.updates, facts.standing, facts.reasons].some((x) => x.length > 0);

  return (
    <>
    <div className={styles.page} data-embedded={embedded || undefined}>
      {!embedded && <CaseHead c={c} />}
      {flag("projects") && <ArchiveBanner c={c} quiet={embedded} />}
      <div className={styles.split}>
        <div className={styles.stack}>
          {embedded ? <EmbeddedCaseCard c={c} raiserInactive={raiserInactive} />
            : <FullCaseCard c={c} raiserInactive={raiserInactive} attachments={attachments} chain={chain} shots={shots} onOpenShot={setBig} />}
          {flag("discussion") && <DiscussionPanel c={c} />}
          {/* Embedded, the versions are in History with Compare; the panel stays for a discussion, where a new version is the raiser's move. */}
          {(!embedded || c.discussion !== null) && <VersionsPanel c={c} mine={mine} />}
        </div>
        <div className={styles.stack}>
          {(!embedded || standsBehind) && (
            <CaseYourMove c={c} embedded={embedded} mine={mine} {...facts} note={note} setNote={setNote} sendNote={sendNote} />
          )}
          {/* What happened: one line that opens (DESIGN_RULES §9), its last day beside it. Embedded beside an idea, History in the column next
              to it says the same (components/cases/IdeaSide), so it is left out there: one fact once. */}
          {!embedded && <CaseHistory c={c} />}
        </div>
      </div>
    </div>
    {big !== null && shots[big] && <CaseLightbox shots={shots} big={big} setBig={setBig} />}
    </>
  );
}

/**
 * `raiserInactive`: the server says the person who raised it by name has left; false in the demo and without a database.
 * `embedded`: drawn under the idea card on the idea's one page (/idea?id=, Kevin 16 Nov 2026). The card already shows the
 * title, the text, who raised it, the desk, the versions and the chats, so they are left out here; what stays is what only
 * this view has: the approval line, the moves, the routing, cost and the history.
 */
export function CaseDetailView({ caseId, raiserInactive = false, embedded = false }: { caseId: string; raiserInactive?: boolean; embedded?: boolean }) {
  const look = useLook();
  if (!look.ready) return embedded ? null : <PageSkeleton kind="detail" />;
  const c = look.S.cases.find((x) => x.id === caseId);
  if (c && canOpen(look, c)) return <OpenCase c={c} raiserInactive={raiserInactive} embedded={embedded} />;
  return embedded ? null : <NoCase caseId={caseId} />;
}
