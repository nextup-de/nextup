"use server";
// The bug icon's submit (components/report/ReportButton.tsx). docs/plans/2026-09-27_platform.md, "Tickets".
//
// The report is stored in this stack first - screenshot included - so nothing is lost when
// admin.sellux.ch is unreachable; server/tickets-sync.ts forwards it and keeps retrying. The
// reporter gets a confirmation mail and finds the report under "My reports".
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { ReportInput, confirmationMail, parseScreenshot, ticketLabel, type Screenshot } from "@/features/tickets";
import { getViewerFor } from "@/features/auth/session";
import { companyUrl, singleCompany } from "@/features/tenant/urls";
import { getDb, hasDatabase } from "@/lib/db/client";
import { companyBySlug } from "@/lib/db/companies";
import { loadPrivacyPolicy } from "@/lib/db/privacy-settings";
import { createTicket } from "@/lib/db/tickets";
import { mailConfigured, sendMail } from "@/server/mail";
import { throttle } from "@/server/throttle";
import { syncTickets } from "@/server/tickets-sync";
import { isAdmin } from "@/server/admin-auth";
import { consoleWriteRefusal } from "@/server/console-write";
import { policyFor } from "@/features/admin/stages";
import { z } from "zod";
import { badInput, parseInput, type BadInput } from "./input";
import { type ActionResult, fail, ok } from "./result";

export type ReportResult = ActionResult<{ label: string }, string> | BadInput;

// The report's fields are ReportInput's to judge; here only that they come as one plain object.
const Report = z.record(z.string(), z.unknown());
const TicketInput = z.tuple([z.string(), Report]);
const AdminInput = z.tuple([Report]);

type Reporter = { companyId: string; slug: string; stage: string; userId: string | null; role: string; email: string | null };

async function file(reporter: Reporter, raw: unknown, applyPolicy = false): Promise<ReportResult> {
  const parsed = ReportInput.safeParse(raw);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "That report is not complete.");
  const input = parsed.data;

  let screenshot: Screenshot | null = null;
  if (input.screenshot) {
    const shot = parseScreenshot(input.screenshot);
    if ("error" in shot) return fail(shot.error);
    screenshot = shot;
  }

  // The company's screenshot switch (GDP D17): off, the ticket is stored and forwarded without it.
  if (applyPolicy && screenshot && !(await loadPrivacyPolicy(reporter.companyId)).reportScreenshots) screenshot = null;

  const wait = await throttle("ticketReport", `${reporter.companyId}|${reporter.userId ?? "admin"}`);
  if (wait) return fail(wait);

  const context: Prisma.InputJsonValue = {
    ...input.context,
    stage: reporter.stage,
    appCommit: process.env.NEXTUP_COMMIT || null,
  };
  const { number } = await createTicket({
    companyId: reporter.companyId,
    reporterId: reporter.userId,
    reporterRole: reporter.role,
    input: { kind: input.kind, impact: input.impact, description: input.description, expected: input.expected },
    context,
    screenshot,
    // "Opened by / assign to" is for us on demo stacks; a real company's report never carries it.
    ...(policyFor(reporter.stage).switchPerson ? { openedBy: input.openedBy, assignee: input.assignee } : { openedBy: "", assignee: "" }),
  });
  const label = ticketLabel(number);

  // Neither of these may keep the person waiting or fail their report.
  if (reporter.email && mailConfigured()) {
    const mail = confirmationMail(label, input, `${companyUrl(reporter.slug)}/reports`);
    void sendMail({ to: reporter.email, ...mail }).then((r) => {
      if (!r.ok) console.warn(`[tickets] confirmation for ${label}: ${r.error}`);
    });
  }
  void syncTickets();

  revalidatePath(`/${reporter.slug}/reports`);
  return ok({ label });
}

/** A signed-in person of `slug` reports from the dashboard. */
export async function reportTicket(slug: string, raw: unknown): Promise<ReportResult> {
  if (!parseInput(TicketInput, [slug, raw])) return badInput();
  if (!hasDatabase()) return fail("Reports need the database - this is the offline demo.");
  const viewer = await getViewerFor(slug);
  if (!viewer) return fail("Your session ended. Log in again, then send the report.");
  const [company, user] = await Promise.all([
    getDb().company.findUnique({ where: { id: viewer.companyId }, select: { stage: true } }),
    getDb().user.findFirst({ where: { companyId: viewer.companyId, id: viewer.userId }, select: { email: true } }),
  ]);
  return file(
    {
      companyId: viewer.companyId,
      slug,
      stage: company?.stage ?? "demo",
      userId: viewer.userId,
      role: viewer.role,
      email: user?.email ?? null,
    },
    raw,
    true,
  );
}

/** The company admin (/admin) reports. Only where this deployment serves one company. */
export async function reportFromAdmin(raw: unknown): Promise<ReportResult> {
  if (!parseInput(AdminInput, [raw])) return badInput();
  if (!hasDatabase() || !(await isAdmin())) return fail("Log in to the admin area first.");
  const refused = await consoleWriteRefusal();
  if (refused) return fail(refused);
  const slug = singleCompany();
  if (!slug) return fail("Reports from /admin need a single-company stack.");
  const company = await companyBySlug(slug, { id: true, stage: true });
  if (!company) return fail(`There is no company "${slug}" yet - create it first.`);
  return file({ companyId: company.id, slug, stage: company.stage, userId: null, role: "admin", email: null }, raw);
}
