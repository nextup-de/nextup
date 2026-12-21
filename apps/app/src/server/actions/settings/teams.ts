"use server";
// /<company>/settings/teams: the company's Teams switch and the test card (TMS-F1, D16). Each action starts
// with companyAdminOf and names the company id from the guard, never one from the form.
import { revalidatePath } from "next/cache";
import { auditChanges } from "@/features/audit";
import { attachment, textCard } from "@/features/teams/cards";
import { TEAMS_SYSTEM, teamsApp } from "@/features/teams/config";
import { companyPrefix } from "@/features/tenant/urls";
import type { MessageKey } from "@/i18n";
import { createT } from "@/i18n";
import { localeForUser } from "@/i18n/server";
import { getDb } from "@/lib/db/client";
import { conversationOf } from "@/lib/db/teams";
import { recordAudit, settingsActor } from "@/server/audit/record";
import { sendActivity } from "@/server/teams/connector";
import { type ActionResult, fail, ok } from "../result";
import { audited } from "./audited";
import { companyAdminOf } from "./guard";
import { formText } from "@/lib/utils/form";
import { badInput, formArgs, parseInput } from "../input";

const SwitchInput = formArgs("slug", "on");
const TestCardInput = formArgs("slug");

/** `detail` fills the {error} of `testFailed`. */
/** A saved switch or a sent test card answers the note to show; a refusal may carry what Teams said. */
export type TeamsResult = ActionResult<{ note: MessageKey }, MessageKey, { detail?: string }>;
/** The form's state for `useActionState`: null until the first submit. */
export type TeamsFormState = TeamsResult | null;

/** Switch Teams on or off. On needs this stack's bot registration and the company's Microsoft tenant id. */
export async function setTeamsOnAction(_prev: TeamsFormState, form: FormData): Promise<TeamsResult> {
  if (!parseInput(SwitchInput, [_prev, form])) return badInput();
  const slug = formText(form, "slug");
  const viewer = slug ? await companyAdminOf(slug) : null;
  if (!viewer) return fail("settingsTeams.forbidden");
  const on = formText(form, "on") === "on";
  if (on) {
    if (!teamsApp()) return fail("settingsTeams.notConfigured");
    const company = await getDb().company.findUnique({ where: { id: viewer.companyId }, select: { entraTenantId: true } });
    if (!company?.entraTenantId) return fail("settingsTeams.noTenant");
  }
  const saved = await audited(
    viewer.companyId,
    (was: boolean | null) => ((was ?? false) === on ? null : {
      actor: settingsActor(viewer), action: "audit.settings.teams", target: { kind: "integration", id: TEAMS_SYSTEM },
      changes: auditChanges({ teams: was }, { teams: on }), source: "settings",
    }),
    async (tx) => {
      const where = { companyId_system: { companyId: viewer.companyId, system: TEAMS_SYSTEM } };
      const row = await tx.integration.findUnique({ where, select: { on: true, enabledAt: true } });
      await tx.integration.upsert({
        where,
        create: { companyId: viewer.companyId, system: TEAMS_SYSTEM, on, enabledAt: on ? new Date() : null, settings: {}, updatedBy: viewer.userId },
        update: { on, enabledAt: on ? (row?.enabledAt ?? new Date()) : row?.enabledAt ?? null, updatedBy: viewer.userId },
      });
      return row ? row.on : null;
    },
  );
  if (!saved.ok) return fail("settingsTeams.auditFailed");
  revalidatePath(`${companyPrefix(slug)}/settings/teams`);
  return ok({ note: "settingsTeams.saved" });
}

/** A text card straight through the connector to the admin's own conversation with the bot. */
export async function sendTestCardAction(_prev: TeamsFormState, form: FormData): Promise<TeamsResult> {
  if (!parseInput(TestCardInput, [_prev, form])) return badInput();
  const slug = formText(form, "slug");
  const viewer = slug ? await companyAdminOf(slug) : null;
  if (!viewer) return fail("settingsTeams.forbidden");
  const app = teamsApp();
  if (!app) return fail("settingsTeams.notConfigured");
  const conversation = await conversationOf(viewer.companyId, viewer.userId);
  if (!conversation) return fail("settingsTeams.testNoChat");

  const company = await getDb().company.findUnique({ where: { id: viewer.companyId }, select: { name: true } });
  const locale = await localeForUser(viewer.companyId, viewer.userId);
  const t = createT(locale);
  const card = textCard(
    { subject: t("settingsTeams.testSubject"), text: t("settingsTeams.testText", { company: company?.name ?? slug }) },
    locale,
  );
  try {
    const sent = await sendActivity(app, conversation.serviceUrl, conversation.conversationId, { type: "message", attachments: [attachment(card)] });
    if (sent.status < 200 || sent.status >= 300) return fail("settingsTeams.testFailed", { detail: `Teams answered ${sent.status}` });
  } catch (e) {
    return fail("settingsTeams.testFailed", { detail: (e instanceof Error ? e.message : String(e)).slice(0, 200) });
  }
  try {
    await recordAudit(viewer.companyId, {
      actor: settingsActor(viewer), action: "audit.settings.teams", target: { kind: "integration", id: TEAMS_SYSTEM },
      changes: { testCard: { before: null, after: "sent" } }, source: "settings",
    });
  } catch (e) {
    console.error(`[audit] audit.settings.teams not written: ${e instanceof Error ? e.message : String(e)}`);
  }
  revalidatePath(`${companyPrefix(slug)}/settings/teams`);
  return ok({ note: "settingsTeams.testSent" });
}
