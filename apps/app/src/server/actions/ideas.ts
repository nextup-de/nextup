"use server";
// The idea studio's drafts (docs/IDEAS.md). Every action works on the viewer's own drafts only;
// without a database and a session there is nothing server-side, and the page keeps its drafts
// in the browser instead (components/ideas/studio/localDrafts.ts) - these return { ok: false } in that case.
//
// Publishing is checked here, not in the browser: the draft must still be open and the score is
// recomputed from the stored turns; only then may the page append case.raised. The draft is marked
// published by that append, in the same transaction (appendEventAction): a refused raise leaves
// it open. The score does not gate publishing - the author decides when it is ready.
import { z } from "zod";
import { getViewerFor } from "@/features/auth/session";
import { scoreDraft, type DraftSummary, type DraftView } from "@/features/ideas/drafts";
import { ideaFromTurns } from "@/features/ideas/coach";
import { hasDatabase } from "@/lib/db/client";
import { createDraft, discardDraft, listDrafts, loadPublishThreshold, purgeDiscardedDrafts, saveDraftMeta } from "@/lib/db/ideas";
import { getDraft } from "@/server/read-models/idea-draft";
import { loadAssistSettings } from "@/lib/db/assist";
import { draftToPublish, serverIdeaContext, type Audience } from "@/server/ideas";
import { suggestReplies, type Reply } from "@/features/ideas/replies";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { say } from "./input";

const Slug = z.string().min(1).max(64);
const Id = z.string().min(1).max(64);

async function me(slug: string) {
  if (!hasDatabase()) return null;
  return getViewerFor(slug);
}

/** Why a draft action did nothing: no session (or no database, or a malformed call), or no such open draft of the viewer. */
type DraftRefusal = "signed-out" | "not-found";

export async function listIdeaDraftsAction(input: { slug: string }): Promise<ActionResult<{ drafts: DraftSummary[]; threshold: number }, DraftRefusal>> {
  const p = z.object({ slug: Slug }).safeParse(input);
  const v = p.success ? await me(p.data.slug) : null;
  if (!v) return fail("signed-out");
  const [drafts, threshold, settings] = await Promise.all([listDrafts(v.companyId, v.userId), loadPublishThreshold(v.companyId), loadAssistSettings(v.companyId)]);
  // Retention on use, as the assistant does it: no scheduler to forget.
  purgeDiscardedDrafts(v.companyId, settings.retentionDays).catch((e) => console.error("[ideas] purge", e instanceof Error ? e.message : e));
  return ok({ drafts, threshold });
}

export async function getIdeaDraftAction(input: { slug: string; id: string }): Promise<ActionResult<DraftView, DraftRefusal>> {
  const p = z.object({ slug: Slug, id: Id }).safeParse(input);
  const v = p.success ? await me(p.data.slug) : null;
  if (!p.success || !v) return fail("signed-out");
  const draft = await getDraft(v.companyId, v.userId, p.data.id);
  return draft ? ok(draft) : fail("not-found");
}

export async function createIdeaDraftAction(input: { slug: string }): Promise<ActionResult<{ id: string }, DraftRefusal>> {
  const p = z.object({ slug: Slug }).safeParse(input);
  const v = p.success ? await me(p.data.slug) : null;
  if (!v) return fail("signed-out");
  return ok({ id: await createDraft(v.companyId, v.userId) });
}

const Meta = z.object({
  slug: Slug, id: Id,
  title: z.string().trim().min(1).max(140).optional(),
  affected: z.array(z.string().min(1).max(120)).max(50).optional(),
  attachments: z.number().int().min(0).max(4).optional(),
});

export async function saveIdeaDraftAction(input: z.input<typeof Meta>): Promise<ActionResult<null, DraftRefusal>> {
  const p = Meta.safeParse(input);
  const v = p.success ? await me(p.data.slug) : null;
  if (!p.success || !v) return fail("signed-out");
  const { title, affected, attachments } = p.data;
  return (await saveDraftMeta(v.companyId, v.userId, p.data.id, { title, affected, attachments })) ? ok() : fail("not-found");
}

export async function discardIdeaDraftAction(input: { slug: string; id: string }): Promise<ActionResult<null, DraftRefusal>> {
  const p = z.object({ slug: Slug, id: Id }).safeParse(input);
  const v = p.success ? await me(p.data.slug) : null;
  if (!p.success || !v) return fail("signed-out");
  return (await discardDraft(v.companyId, v.userId, p.data.id)) ? ok() : fail("not-found");
}

// The suggested answers for a draft that is reopened (a new message brings its own with the score).
// Server mode reads the viewer's stored draft; the local demo sends its turns along.
const RepliesIn = z.object({
  slug: Slug, id: Id.optional(),
  turns: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) })).max(40).default([]),
  affected: z.array(z.string().min(1).max(120)).max(50).default([]),
  attachments: z.number().int().min(0).max(4).default(0),
});
export async function ideaRepliesAction(input: z.input<typeof RepliesIn>): Promise<ActionResult<{ replies: Reply[] }, DraftRefusal>> {
  const p = RepliesIn.safeParse(input);
  if (!p.success) return fail("signed-out");
  let d: { turns: { role: "user" | "assistant"; text: string }[]; affected: string[]; attachments: number } = p.data;
  let audience: Audience = null;
  if (hasDatabase()) {
    const v = await me(p.data.slug);
    const stored = v && p.data.id ? await getDraft(v.companyId, v.userId, p.data.id) : null;
    if (!stored || stored.status !== "draft") return fail("not-found");
    d = stored;
    audience = v;
  }
  if (!d.turns.some((t) => t.role === "user")) return ok({ replies: [] });
  const ctx = await serverIdeaContext(p.data.slug, audience);
  const now = scoreDraft(d, ctx);
  return ok({ replies: suggestReplies({ text: ideaFromTurns(d.turns).text, affected: d.affected, attachments: d.attachments }, now, ctx) });
}

export type PublishResult = ActionResult<{ title: string; body: string; overall: number }, string>;

// The page mints the case id (so the case.raised it appends next carries it) and asks first. This writes
// nothing: the case.raised that names this draft publishes it (appendEventAction).
export async function publishIdeaDraftAction(input: { slug: string; id: string; caseId: string }): Promise<PublishResult> {
  const p = z.object({ slug: Slug, id: Id, caseId: z.string().regex(/^c_[a-z0-9]{4,40}$/) }).safeParse(input);
  const v = p.success ? await me(p.data.slug) : null;
  if (!p.success || !v) return fail(await say("ideas.publishSignIn"));
  const d = await draftToPublish(p.data.slug, v, p.data.id);
  if (!d) return fail(await say("cases.actionDraftClosed"));
  return ok({ title: d.title, body: d.body, overall: d.overall });
}
