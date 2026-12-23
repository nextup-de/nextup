"use client";
// Settings -> Approvals: who looks at a new idea first, for how many days, and who stands in.
import type { ReactNode } from "react";
import type { ApprovalConfig } from "@/features/approvals/types";
import { useT } from "@/i18n/client";
import { DaysRow, RoleSelect, type FieldErrors, type RoleOption } from "./ApprovalsField";
import { Card, Row } from "./SettingsParts";
import s from "./settings.module.css";

type Props = {
  review: ApprovalConfig["review"]; roles: RoleOption[]; errorOf: FieldErrors;
  on: boolean; onSwitch: (on: boolean) => void;
  foot: ReactNode;
};

export function ApprovalsReviewCard({ review, roles, errorOf, on, onSwitch, foot }: Props) {
  const t = useT();
  return (
    <Card title={t("approvals.routeReview")}>
      <label className={s.switch}>
        <input
          type="checkbox" role="switch" name="reviewOn" value="on" checked={on} onChange={(e) => onSwitch(e.target.checked)}
          data-testid="settings-approvals-review-on"
        />
        {t("approvals.reviewOn")}
      </label>
      <Row id="reviewRole" label={t("approvals.reviewRole")} wide error={errorOf("reviewRole")}>
        <RoleSelect
          id="reviewRole" name="reviewRole" roles={roles} empty={t("settingsOrg.pickRole")} error={errorOf("reviewRole")}
          defaultValue={review.roleId ?? ""} data-testid="settings-approvals-review-role"
        />
      </Row>
      <DaysRow
        name="reviewDays" label={t("approvals.reviewDays")} error={errorOf("reviewDays")} max={4} days={review.days}
        testId="settings-approvals-review-days"
      />
      <Row id="reviewDeputy" label={t("approvals.reviewDeputy")} wide error={errorOf("reviewDeputy")}>
        <RoleSelect
          id="reviewDeputy" name="reviewDeputy" roles={roles} empty={t("settingsOrg.routeNone")} error={errorOf("reviewDeputy")}
          defaultValue={review.deputyRoleId ?? ""} data-testid="settings-approvals-review-deputy"
        />
      </Row>
      {foot}
    </Card>
  );
}
