"use client";
// Settings -> Approvals: who looks at a new idea first (the review), who must approve a yes (the rules) and the councils.
// One form in three cards; any Save sends all of it. Props in, JSX out: the page loads the config, the roles and the calendar.
import { useActionState } from "react";
import type { ApprovalConfig } from "@/features/approvals/types";
import { useT } from "@/i18n/client";
import { refusalOf } from "@/server/actions/result";
import { saveApprovalsAction } from "@/server/actions/settings/approvals";
import type { SettingsFormState } from "@/server/actions/settings/company";
import { ApprovalsCouncilsCard } from "./ApprovalsCouncilsCard";
import type { RoleOption } from "./ApprovalsField";
import { ApprovalsReviewCard } from "./ApprovalsReviewCard";
import { ApprovalsRulesCard } from "./ApprovalsRulesCard";
import { DemoNote, Foot, SettingsHead } from "./SettingsParts";
import { useApprovalsForm, type CouncilView } from "./useApprovalsForm";
import s from "./settings.module.css";

type Props = {
  slug: string; config: ApprovalConfig; roles: RoleOption[]; routes: { key: string; type: string }[]; councils: CouncilView[]; demo?: boolean;
};

export function ApprovalsSettings({ slug, config, roles, routes, councils, demo }: Props) {
  const t = useT();
  const [state, act, pending] = useActionState<SettingsFormState, FormData>(saveApprovalsAction, null);
  const form = useApprovalsForm(config, councils);
  const refused = refusalOf(state);
  const errorOf = (name: string) => (refused?.field === name ? t(refused.error) : undefined);
  const save = (testId?: string) => (
    <button className={s.save} type="submit" disabled={pending || demo} data-testid={testId}>
      {pending ? t("settingsCompany.saving") : t("settingsCompany.save")}
    </button>
  );
  const shared = { roles, errorOf };

  return (
    <form action={act} className={s.page} data-testid="settings-approvals-form">
      <input type="hidden" name="slug" value={slug} />
      <SettingsHead title={t("approvals.navApprovals")} lede={t("approvals.approvalsLede")} />
      {demo ? <DemoNote text={t("settingsCompany.demoData")} /> : null}
      <ApprovalsReviewCard {...shared} review={config.review} on={form.reviewOn} onSwitch={form.setReviewOn} foot={<Foot>{save()}</Foot>} />
      <ApprovalsRulesCard
        {...shared} approvalDays={config.approvalDays} rules={form.rules} routes={routes} councils={form.councils.rows} foot={<Foot>{save()}</Foot>}
      />
      <ApprovalsCouncilsCard {...shared} councils={form.councils} foot={
        <Foot {...outcome(state, demo, t)}>{save("settings-approvals-save")}</Foot>
      } />
    </form>
  );
}

/** What the last card says about the save: refused as a whole, saved, or that the demo does not save. A refused field says so itself. */
function outcome(state: SettingsFormState, demo: boolean | undefined, t: ReturnType<typeof useT>) {
  const refused = refusalOf(state);
  if (refused && !refused.field) return { status: t(refused.error), tone: "error" as const, statusTestId: "settings-approvals-error" };
  if (state?.ok) return { status: t("approvals.saved"), statusTestId: "settings-approvals-saved" };
  return { status: demo ? t("approvals.demoOff") : undefined };
}
