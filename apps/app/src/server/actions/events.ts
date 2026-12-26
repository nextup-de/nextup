"use server";
// The one write path for domain state. "Events, not edits": the UI appends a fact and everything
// is re-derived by reduce(seed, log).
//
// The client mints the event id and sends the event it optimistically rendered; the server
// decides who the actor is. A client cannot post as somebody else, and cannot pick the day.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { meFor, type Actor } from "@/features/auth/identity";
import { choosesPosting, DEFAULT_POST_AS, eventLabel } from "@/features/ideas/posting";
import { getViewerFor, type Viewer } from "@/features/auth/session";
import type { CaseEventType, EventPayload } from "@/features/cases/events";
import { APP_EVENT_TYPES, DISCUSSION_EVENT_TYPES, needsProjectsFlag } from "@/features/cases/persist";
import { isEnabled } from "@/server/flags";
import { closedTo, mayWrite, onExistingCase } from "@/features/cases/permissions";
import { reduce } from "@/features/cases/reducer";
import { answersByName } from "@/features/cases/veil/facts";
import { seedFor } from "@/server/company-seed";
import { recheckLocked } from "@/lib/db/case-lock";
import { appendEventRow, deleteEventsForTargets, loadLogAround, resetCompanyLog } from "@/lib/db/events";
import { markPublished } from "@/lib/db/ideas";
import type { Tx } from "@/lib/db/integrations";
import { namesPeople } from "@/server/veil";
import { draftToPublish } from "@/server/ideas";
import { stampAudience } from "@/server/audience";
import { getDb, hasDatabase } from "@/lib/db/client";
import { companyBySlug } from "@/lib/db/companies";
import { loadMembers } from "@/lib/db/knowledge";
import { issueSession } from "@/server/issue-session";
import { prepareAgentAppend } from "./append/agent";
import { prepareApprovalAppend } from "./append/approval";
import { prepareCaseAppend } from "./append/case";
import { prepareOverloadAppend } from "./append/overload";
import { prepareProjectAppend } from "./append/project";
import type { SecondCase } from "./append/shared";
import { storable } from "./append/storable";
import { entryFor } from "@/server/setup-open";
import { policyFor } from "@/config/stages";
import { stampDept, stampEvent, underHandle } from "@/features/cases/stamp";
import { loadUnitPeople } from "@/lib/db/pseudonymise";
import { kicksJira } from "@/features/projects/pages";
import { kickJira } from "@/server/jira-sync";
import { kickFolders } from "@/server/files/auto-folder";
import { proposeOnRaise } from "@/server/routing";
import { getLocale } from "@/i18n/server";
import { createT, type MessageKey, type T } from "@/i18n";
import type { ShellNews } from "@/features/cases/shell-news";
import { watchShell } from "@/server/shell-news";
import { badInput, parseInput } from "./input";

// Same ceiling as the integration endpoint (features/integrations MAX_PAYLOAD_BYTES): one event
// is a title, a body and a few ids, never a file.
const MAX_PAYLOAD_CHARS = 16 * 1024;
const Payload: z.ZodType<EventPayload> = z
  .looseObject({})
  .refine((p) => JSON.stringify(p).length <= MAX_PAYLOAD_CHARS) as unknown as z.ZodType<EventPayload>;

const Input = z.object({
  slug: z.string().min(1),
  id: z.string().min(1).max(64),
  type: z.enum(APP_EVENT_TYPES),
  target: z.string().min(1).max(64).nullable(),
  payload: Payload,
  /** A case.raised from the idea studio: the draft it publishes, with the case or not at all. */
  draftId: z.string().min(1).max(64).optional(),
  /** What the browser has, when it can take only what is new; without it the page is loaded again. */
  held: z.object({ mark: z.string().max(100), stamp: z.string().max(100) }).optional(),
});

export type AppendInput = z.input<typeof Input>;
/** `news`: what the write changed for this viewer; without it the answer carries the page as it now is. */
export type AppendOutcome = { ok: true; news?: ShellNews } | { ok: false; error: string };

const SlugInput = z.tuple([z.string()]);
const DeleteAddedInput = z.tuple([z.string(), z.array(z.string())]);
const SwitchUserInput = z.tuple([z.string(), z.string()]);

/** Only a manager may move everyone's clock or wipe the company's history. */
const isDemoOwner = (role: string) => role === "manager";

/**
 * And only in a demo company. From sandbox on the history is real people's cases: nobody rewinds
 * it, wipes it or moves its clock from a dev panel (policyFor in config/stages.ts).
 */
async function mayRewriteHistory(companyId: string): Promise<boolean> {
  const company = await getDb().company.findUnique({ where: { id: companyId }, select: { stage: true } });
  return Boolean(company && policyFor(company.stage).rewriteHistory);
}

export async function appendEventAction(input: AppendInput): Promise<AppendOutcome> {
  const locale = await getLocale();
  const t = createT(locale);
  if (!hasDatabase()) return { ok: false, error: t("cases.actionNoDatabase") };

  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: t("cases.actionBadEvent") };
  const { slug, id, type, target, draftId } = parsed.data;
  let { payload } = parsed.data;
  if (draftId && type !== "case.raised") return { ok: false, error: t("cases.actionBadEvent") };

  const viewer = await getViewerFor(slug);
  if (!viewer) return { ok: false, error: t("cases.actionSessionExpired") };

  // Behind a flag until admin.sellux.ch turns it on for this company (src/config/flags.ts).
  if (DISCUSSION_EVENT_TYPES.includes(type) && !(await isEnabled(slug, "discussion"))) {
    return { ok: false, error: t("cases.actionDiscussionOff") };
  }
  if (needsProjectsFlag(type, payload) && !(await isEnabled(slug, "projects"))) {
    return { ok: false, error: t("cases.actionProjectsOff") };
  }

  // Who may do this to this case? Answered against the reduced log, the same state every browser
  // renders - the buttons the UI hides are hidden here too (features/cases/permissions.ts). Only the part of
  // the log that decides this target and the project it names: the same state for them, without replaying
  // the company's whole history on every click (lib/db/events.ts loadLogAround).
  const seed = await seedFor(slug);
  const targets = [target, typeof payload.projectId === "string" ? payload.projectId : null];
  const log = await loadLogAround(viewer.companyId, seed, targets);
  const who: Actor = { role: viewer.role, userId: viewer.userId, me: meFor(viewer.userId, seed.seats), name: viewer.name, handle: viewer.handle };
  const access = onExistingCase(type) ? { roles: seed.roles ?? [], members: await loadMembers(viewer.companyId) } : undefined;
  const state = reduce(seed, log);
  // Asked before the hooks too: they read the case, and their answer would tell a private one from none.
  if (closedTo(who, { type, target, payload }, state, access)) return { ok: false, error: t("cases.permNoCase") };
  // An id the browser got for somebody under a handle becomes theirs again, for this idea only; a person nobody knows is refused alike.
  const named = await namesPeople(viewer.companyId, viewer.userId, target, payload, log.events, seed);
  if (named === null) return { ok: false, error: t("cases.actionNoPerson") };
  payload = named;
  let second: SecondCase | undefined;
  // Composer (docs/process/README.md): a phase checks or stamps its events in append/<area>.ts, never here.
  for (const prepare of [prepareCaseAppend, prepareProjectAppend, prepareAgentAppend, prepareApprovalAppend, prepareOverloadAppend]) {
    const hook = await prepare({ companyId: viewer.companyId, viewer: { userId: viewer.userId, role: viewer.role }, type, target, payload, state, seed, locale });
    if (!hook.ok) return { ok: false, error: hook.error };
    payload = hook.payload;
    second ??= hook.second;
  }
  const verdict = mayWrite(who, { type, target, payload }, state, locale, access);
  if (!verdict.ok) return verdict;
  if (!storable(seed, log, { id, type, target, payload, actor: viewer.name, actorUserId: viewer.userId })) {
    return { ok: false, error: t("cases.actionBadEvent") };
  }

  if (type === "day.advanced" && !(await mayRewriteHistory(viewer.companyId))) {
    return { ok: false, error: t("cases.actionRealCompany") };
  }

  // The actor is derived here, never taken from the client: a member posts under their handle, or by name when they
  // chose so for this raise; everyone else by name. On their own case a raiser keeps the label they
  // raised it with, so a handle and a name never meet on one case (features/ideas/posting.ts). Whom somebody wrote to by
  // name answers by name: only those two read it, and under the handle it would say whose handle it is.
  const own = target ? state.cases.find((c) => c.id === target) : undefined;
  const byName = target !== null && typeof payload.withUserId === "string" && answersByName(log.events, seed, target, viewer.userId, payload.withUserId);
  const actor = byName ? viewer.name : eventLabel(viewer, { type, payload }, own, seed.postAs ?? DEFAULT_POST_AS);

  // The seat a raise lands on is the server's call, whatever the client sent (features/cases/stamp.ts).
  let stored = await stampAudience(viewer.companyId, type, stampEvent(type, payload, seed, { raiserUserId: viewer.userId, today: state.day }));
  // The choice is kept as a fact only where it took effect: a member who posted by name.
  if (type === "case.raised") {
    const rest = { ...stored };
    delete rest.asName;
    stored = choosesPosting(viewer) && actor === viewer.name ? { ...rest, asName: true } : rest;
  }
  // So is the department next to a handle: kept only when the raiser's own unit is big enough to hide in.
  if (type === "case.raised" && underHandle(actor) && stored.fromDept) {
    stored = stampDept(type, stored, { label: actor, userId: viewer.userId }, await loadUnitPeople(viewer.companyId));
  }
  // So is the routing proposal: the brain's or the keywords', whatever the browser sent (server/routing.ts).
  if (type === "case.raised") stored = { ...stored, proposal: await proposeOnRaise(slug, viewer.companyId, stored) };

  // A raise from a draft publishes it in the same transaction, so a refused raise leaves the draft open and a
  // published draft always has its case. Another tab that published it first makes this raise fail too.
  const pub = draftId ? await draftToPublish(slug, viewer, draftId) : null;
  if (draftId && !pub) return { ok: false, error: t("cases.actionDraftClosed") };
  // The check above read the log before this transaction. Two people deciding at the same moment both pass it, so it is made
  // again under the case's lock (both cases' for a merge or a link), as an approval's answer is; what the server stamped
  // rests on the same facts it asks for.
  const asked = payload;
  const along = async (tx: Tx) => {
    if (target !== null) {
      await recheckLocked(tx, viewer.companyId, seed, { id, targets: [...targets, second?.id] }, log, (now) => {
        const again = mayWrite(who, { type, target, payload: asked }, reduce(seed, now), locale, access);
        return again.ok ? null : again.error;
      });
      const why = await second?.refusal(tx);
      if (why) throw new Error(why);
    }
    if (draftId && pub && target && !(await markPublished(viewer.companyId, viewer.userId, draftId, target, pub, tx))) throw new Error(t("cases.actionDraftClosed"));
  };
  const newsOf = await watchShell(viewer, seed, log, { id, type, target, payload: stored }, parsed.data.held);
  const result = await appendEventRow(
    viewer.companyId,
    { id, day: 0, type: type as CaseEventType, actor, targetId: target, payload: stored },
    { actorUserId: viewer.userId, along },
  );
  if (!result.ok) return { ok: false, error: result.error };

  // The mails for this event come from the outbox: server/notify/dispatch.ts plans them from the log.
  // A person's project event (or a yes that opens a project) is Jira's to hear about now, not in a minute.
  if (kicksJira(type) || type === "case.decided") kickJira(slug);
  // A new idea gets its SharePoint folder, and a yes links it to the project, now and not in five minutes.
  if (type === "case.raised" || type === "case.decided") kickFolders(slug);

  const news = await newsOf();
  if (news) return { ok: true, news };
  revalidatePath("/" + slug, "layout");
  revalidatePath("/", "layout"); // subdomain mode: the company is the host, so the path has no slug
  return { ok: true };
}

type DevPanelViewer = { ok: true; viewer: Viewer; t: T } | { ok: false; error: string };

/** What every action of the dev panel asks first: a database, then a session for this company. */
async function devPanelViewer(slug: string): Promise<DevPanelViewer> {
  const t = createT(await getLocale());
  if (!hasDatabase()) return { ok: false, error: t("cases.actionNoDatabase") };
  const viewer = await getViewerFor(slug);
  return viewer ? { ok: true, viewer, t } : { ok: false, error: t("cases.actionSessionExpired") };
}

/** The dev panel's viewer when they may also rewrite the history: a manager (`onlyManager` refuses the others), in a demo company. */
async function historyOwner(slug: string, onlyManager: MessageKey): Promise<DevPanelViewer> {
  const by = await devPanelViewer(slug);
  if (!by.ok) return by;
  if (!isDemoOwner(by.viewer.role)) return { ok: false, error: by.t(onlyManager) };
  return (await mayRewriteHistory(by.viewer.companyId)) ? by : { ok: false, error: by.t("cases.actionRealCompany") };
}

/** Dev panel: put this company back to its seed. Shared - it resets for everyone. */
export async function resetCompanyAction(slug: string): Promise<AppendOutcome> {
  if (!parseInput(SlugInput, [slug])) return badInput();
  const by = await historyOwner(slug, "cases.actionResetManager");
  if (!by.ok) return by;

  await resetCompanyLog(by.viewer.companyId);
  revalidatePath("/" + slug, "layout");
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Dev panel: drop the cases raised during this demo, keeping the seed ones. */
export async function deleteAddedAction(slug: string, caseIds: string[]): Promise<AppendOutcome> {
  if (!parseInput(DeleteAddedInput, [slug, caseIds])) return badInput();
  const by = await historyOwner(slug, "cases.actionDeleteManager");
  if (!by.ok) return by;

  await deleteEventsForTargets(by.viewer.companyId, caseIds.slice(0, 500));
  revalidatePath("/" + slug, "layout");
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Dev panel, demo stage only: become one of this company's other people. */
export async function switchUserAction(slug: string, userId: string): Promise<AppendOutcome> {
  if (!parseInput(SwitchUserInput, [slug, userId])) return badInput();
  const by = await devPanelViewer(slug);
  if (!by.ok) return by;
  const { t } = by;

  const company = await companyBySlug(slug, { id: true, stage: true });
  if (!company || !policyFor(company.stage).switchPerson) {
    return { ok: false, error: t("cases.actionSwitchDemoOnly") };
  }
  const user = await getDb().user.findFirst({ where: { companyId: company.id, id: userId } });
  if (!user) return { ok: false, error: t("cases.actionNoPerson") };
  if ((await entryFor(company.id, user)) === "refused") return { ok: false, error: t("settingsSetupOpen.refused", { company: slug }) };

  await issueSession(company.id, slug, user);
  revalidatePath("/" + slug, "layout");
  revalidatePath("/", "layout");
  return { ok: true };
}
