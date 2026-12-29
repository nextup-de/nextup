"use client";
// What stands under the idea's card on its one page (/idea?id=, Kevin 16 Nov 2026), built from the event log: the approval line, how it
// was routed, its cost, the discussion and who stands behind it. The card above shows the title, the text, who raised it, the desk, the
// versions and the chats, "Your move" (components/cases/IdeaMove) every move, and History (components/cases/IdeaSide) what happened.
// Open to whoever may see it in their lists or has it on their desk (derive.canOpen): an employee
// only their own, a lead their people's and their desk, a manager everything.
import { useLook } from "@/components/workspace/contexts";
import { canOpen } from "@/components/workspace/derive";
import { useT } from "@/i18n/client";
import { Fold, PersonFace, SectionCard } from "@/components/ui/elements";
import { AnswerPromise } from "@/components/cases/AnswerPromise";
import { CaseRelations } from "@/components/cases/CaseRelations";
import { CaseRouting } from "@/components/cases/CaseRouting";
import { seesRouting } from "@/features/cases/routing-trail";
import { ArchiveBanner } from "@/components/dashboard/shared/ArchiveBanner";
import { DiscussionPanel } from "@/components/dashboard/shared/DiscussionPanel";
import { VersionsPanel } from "@/components/dashboard/shared/VersionsPanel";
import { ApprovalsBlock } from "@/components/cases/ApprovalsBlock";
import { ApproverLine } from "@/components/cases/ApproverLine";
import { CostField } from "@/components/cases/CostField";
import { ReviewBlock } from "@/components/cases/ReviewBlock";
import { isHandle } from "@/lib/utils/format";
import type { ReducedCase } from "@/features/cases/reducer";
import styles from "./CaseDetailView.module.css";
import { caseFacts } from "./caseDetailFacts";
import { CaseStanding } from "./CaseStanding";

type CardProps = { c: ReducedCase; raiserInactive: boolean };

/**
 * The case under the idea's card, whose head already names the desk and the promise: only the moves stay open; what was promised, how it was
 * routed, its cost and its links are one folded line (DESIGN_RULES §9, Kevin 7 Dec 2026: the main text open, everything extra closed).
 */
function CaseCard({ c, raiserInactive }: CardProps) {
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

function OpenCase({ c, raiserInactive }: CardProps) {
  const look = useLook();
  const { flag } = look;
  const { mine, updates, standing, reasons } = caseFacts(look, c);
  return (
    <div className={styles.page}>
      {flag("projects") && <ArchiveBanner c={c} quiet />}
      <CaseCard c={c} raiserInactive={raiserInactive} />
      {flag("discussion") && <DiscussionPanel c={c} />}
      {/* The versions are in History with Compare; the panel stays for a discussion, where a new version is the raiser's move. */}
      {c.discussion !== null && <VersionsPanel c={c} mine={mine} />}
      {/* Drawn only when there is any (DESIGN_RULES §1, §9): the score is in the idea's AI view, the project in "Your move". */}
      {[updates, standing, reasons].some((x) => x.length > 0) && <CaseStanding c={c} mine={mine} updates={updates} standing={standing} reasons={reasons} />}
    </div>
  );
}

/** `raiserInactive`: the server says the person who raised it by name has left; false in the demo and without a database. */
export function CaseDetailView({ caseId, raiserInactive }: { caseId: string; raiserInactive: boolean }) {
  const look = useLook();
  const c = look.ready ? look.S.cases.find((x) => x.id === caseId) : undefined;
  return c && canOpen(look, c) ? <OpenCase c={c} raiserInactive={raiserInactive} /> : null;
}
