"use client";
// The routing page's review card (plan GAT): the triage role for raises no route fits, saved with the
// per-route review choices in the table, which post with this form.
import { useActionState } from "react";
import type { ApprovalConfig } from "@/features/approvals/types";
import type { Knowledge } from "@/features/knowledge";
import { refusalOf } from "@/server/actions/result";
import { useT } from "@/i18n/client";
import { saveRoutingReviewAction } from "@/server/actions/settings/approvals";
import type { SettingsFormState } from "@/server/actions/settings/company";
import { REVIEW_FORM } from "./routingForm";
import type { RoutingState } from "./useRoutingEditor";
import s from "./settings.module.css";
import r from "./RoutingEditor.module.css";

type Props = { v: RoutingState; slug: string; knowledge: Knowledge; approvals: ApprovalConfig; demo?: boolean };

export function RoutingReviewForm({ v, slug, knowledge: k, approvals, demo }: Props) {
  const t = useT();
  const [reviewState, reviewAct, reviewPending] = useActionState<SettingsFormState, FormData>(saveRoutingReviewAction, null);
  const reviewBad = refusalOf(reviewState);
  return (
    <form id={REVIEW_FORM} action={reviewAct} className={s.card} data-testid="settings-routing-review-form">
      <input type="hidden" name="slug" value={slug} />
      <div className={s.cardHead}>
        <h2 className={s.cardTitle}>{t("approvals.triageRole")}</h2>
      </div>
      {approvals.review.on ? (
        <select className={s.input} id="triageRole" disabled aria-label={t("approvals.triageRole")} data-testid="settings-routing-triage"><option>{t("approvals.reviewRole")}</option></select>
      ) : (
        <select className={s.input} id="triageRole" name="triageRole" defaultValue={approvals.triageRoleId ?? ""} aria-label={t("approvals.triageRole")} data-testid="settings-routing-triage">
          <option value="">{t("settingsOrg.routeNone")}</option>
          {k.roles.map((x) => <option key={x.id} value={x.id}>{v.roleLabel(x)}</option>)}
        </select>
      )}
      <p className={s.help}>{t("approvals.triageHint")}</p>
      {reviewBad ? <p className={s.fieldError} role="alert" data-testid="settings-routing-review-error">{t(reviewBad.error)}</p> : null}
      <div className={r.reviewFoot}>
        {reviewState?.ok ? <span className={r.note} role="status" data-testid="settings-routing-review-saved">{t("approvals.saved")}</span> : demo ? <span className={r.note}>{t("approvals.demoOff")}</span> : <span />}
        <button type="submit" className={s.save} disabled={reviewPending || demo} data-testid="settings-routing-review-save">{reviewPending ? t("settingsCompany.saving") : t("settingsCompany.save")}</button>
      </div>
    </form>
  );
}
