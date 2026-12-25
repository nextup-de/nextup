// POST /api/[company]/assist - the raise-page assistant. docs/ASSISTANT.md.
//
// A route handler, not a server action, because the answer streams (server-sent events). Same
// rules as an action: the company comes from the URL segment and must match the signed-in
// viewer; nothing from the body names a company or a person. The pipeline itself - redact, gate
// on classification, tools, check - is features/assist; this file only wires the request to it.
//
// Idea mode (the NextUp AI panel on an idea's page): `caseId` names the idea. In server mode the server reads it for the
// viewer (only an idea they may open) and the body's `idea` is ignored; the local demo has no log here, so the browser sends
// the idea's text, as /ideas/turn takes the draft's turns.
//
// Events:  text  {text, sources}             the checked answer so far (replace, don't append)
//          done  {turnId, text, sources, unsourced, blocked, reason}
//          error {message}
import { z } from "zod";
import { findTenant, peopleOf } from "@/server/tenant";
import { seedFor } from "@/server/company-seed";
import { companyBrief, hasKnowledge, rowsFromSeed, type Knowledge, type Profile } from "@/features/knowledge";
import { getViewerFor } from "@/features/auth/session";
import { assist, ASSIST_PROMPT_VERSION, MAX_HISTORY, MAX_QUESTION, type Source } from "@/features/assist";
import { storedSource } from "@/features/assist/tools";
import { DEFAULT_CEILING } from "@/features/assist/classify";
import { aiGate } from "@/features/ai/gate";
import { aiSettings } from "@/features/ai/settings";
import { stripTags } from "@/features/assist/check";
import { hasDatabase } from "@/lib/db/client";
import { loadKnowledge, loadProfile } from "@/lib/db/knowledge";
import { loadAiSettings } from "@/lib/db/ai";
import { loadAiBudget } from "@/lib/db/ai-usage";
import { recordAiCall } from "@/server/ai/record-call";
import { loadAssistSettings, purgeAssistTurns, recordTurns, type AssistSettings } from "@/lib/db/assist";
import { searchDocumentsFor } from "@/server/assist-search";
import { BODY_MAX, readJson } from "@/server/request-body";
import { clientKey, throttle } from "@/server/throttle";
import { streamingFor } from "@/server/ai";
import { brainTarget } from "@/server/ai/brain-health";
import { ideaBriefFor } from "@/server/assist-idea";
import { MAX_IDEA } from "@/features/assist/idea";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ company: string }> };

const Body = z.object({
  question: z.string().trim().min(3).max(MAX_QUESTION),
  sessionId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(MAX_QUESTION * 2) })).max(MAX_HISTORY * 2).default([]),
  caseId: z.string().min(1).max(64).optional(),
  // Local demo only: the idea's text (features/assist/idea.ts ideaBrief). Ignored with a database.
  idea: z.string().max(MAX_IDEA).optional(),
});

const LOCAL: AssistSettings = { enabled: false, ceiling: DEFAULT_CEILING, retentionDays: 90, dpaSignedAt: null, patterns: [], rules: "" };

const json = (body: Record<string, unknown>, status: number) => Response.json(body, { status });

// Retention runs here, at most hourly per company: no scheduler to forget, and a company that
// never asks anything has nothing to delete.
const PURGE_EVERY_MS = 60 * 60_000;
const lastPurge = ((globalThis as unknown as { __nextupAssistPurge?: Map<string, number> }).__nextupAssistPurge ??= new Map());
function purgeSoon(companyId: string, retentionDays: number) {
  const now = Date.now();
  if (now - (lastPurge.get(companyId) ?? 0) < PURGE_EVERY_MS) return;
  lastPurge.set(companyId, now);
  purgeAssistTurns(companyId, retentionDays).catch((e) => console.error("[assist] purge", e instanceof Error ? e.message : e));
}
const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
const shown = (s: Source[]) => s.map(storedSource);

export async function POST(request: Request, { params }: Ctx) {
  const { company } = await params;
  const tenant = await findTenant(company);
  if (!tenant) return json({ error: "Unknown company." }, 404);

  // Server mode (and so an audit trail) only with a database AND a session for this company -
  // the same line the app layout draws. Signed out with auth configured is a 401.
  const viewer = hasDatabase() ? await getViewerFor(tenant.slug) : null;
  if (hasDatabase() && process.env.AUTH_SECRET && !viewer) return json({ error: "Sign in first." }, 401);
  const audited = viewer !== null;

  const who = viewer?.userId ?? (await clientKey());
  const slow = (await throttle("assistAsk", tenant.slug + ":" + who)) ?? (await throttle("assistAskAll", tenant.slug));
  if (slow) return json({ error: slow }, 429);

  const sent = await readJson(request, BODY_MAX.assist);
  if (!sent.ok && sent.reason === "too-large") return json({ error: "This question is too long." }, 413);
  const parsed = Body.safeParse(sent.ok ? sent.value : null);
  if (!parsed.success) return json({ error: "Ask a question of a few words." }, 400);
  const { question, sessionId, history, caseId } = parsed.data;
  let idea: string | undefined;
  if (caseId) {
    if (audited) {
      const brief = await ideaBriefFor(tenant.slug, viewer, caseId);
      if (!brief) return json({ error: "This idea is not open to you." }, 404);
      idea = brief;
    } else if (!hasDatabase()) idea = parsed.data.idea;
    else return json({ error: "Sign in first." }, 401);
  }

  const settings = audited ? await loadAssistSettings(viewer.companyId) : LOCAL;
  const stage = tenant.stage ?? "demo";
  const ai = audited ? await loadAiSettings(viewer.companyId, stage) : { settings: aiSettings(null, process.env, stage), key: null };
  const budget = audited ? await loadAiBudget(viewer.companyId) : null;
  const gate = aiGate({ stage, hasDatabase: audited, settings: ai.settings, dpaSignedAt: settings.dpaSignedAt, purpose: "assist", assistantOn: settings.enabled, aiRouting: false, budget, stackBrain: brainTarget() !== null });
  if (!gate.on) return json({ error: gate.why, off: true }, 403);

  const seed = await seedFor(tenant.slug);
  let knowledge: Knowledge | null = audited ? await loadKnowledge(viewer.companyId) : null;
  if (!knowledge || !hasKnowledge(knowledge)) {
    let n = 0;
    knowledge = rowsFromSeed(seed, seed.goals, () => "k" + ++n);
  }
  const profile: Profile | null = audited ? await loadProfile(viewer.companyId) : null;
  const people = [
    ...seed.people.map((p) => ({ name: p.name, role: p.role })),
    ...(await peopleOf(tenant)).map((u) => ({ name: u.name, role: "a colleague" })),
  ];
  const redaction = { people, patterns: settings.patterns };
  const provider = streamingFor(gate.settings, ai.key);

  const started = Date.now();
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => controller.enqueue(encoder.encode(sse(event, data)));
      try {
        const out = await assist({
          question,
          history,
          ...(idea ? { idea } : {}),
          ctx: {
            knowledge: knowledge!,
            profile,
            ceiling: settings.ceiling,
            searchDocuments: audited ? searchDocumentsFor(viewer, settings.ceiling) : async () => [],
          },
          prompt: { companyName: tenant.name, brief: companyBrief(knowledge!, profile), rules: settings.rules },
          redaction,
          provider,
          onChecked: (c) => send("text", { text: c.text, sources: shown(c.cited) }),
          signal: request.signal,
        });

        let turnId: string | null = null;
        const retentionDays = audited ? settings.retentionDays : 0;
        if (audited) {
          purgeSoon(viewer.companyId, settings.retentionDays);
          turnId = await recordTurns(viewer.companyId, out.blocked
            ? [{ userId: viewer.userId, sessionId, role: "user", text: out.question, redactions: out.hits, blocked: true, promptVersion: ASSIST_PROMPT_VERSION }]
            : [
                { userId: viewer.userId, sessionId, role: "user", text: out.question, redactions: out.hits, promptVersion: ASSIST_PROMPT_VERSION },
                {
                  userId: viewer.userId, sessionId, role: "assistant", text: stripTags(out.answer.text), sources: out.answer.cited.map(storedSource),
                  redactions: out.answer.hits, unsourced: out.answer.unsourced, model: out.model, promptVersion: ASSIST_PROMPT_VERSION,
                  latencyMs: Date.now() - started, tokensIn: out.tokensIn, tokensOut: out.tokensOut,
                },
              ]);
          // The same answer as a call without person or text: retention and pseudonymising delete the turn, the month's
          // budget must still count it. Stamped with the start, so it lies before its turn (lib/db/ai-usage.ts aiUsage).
          if (!out.blocked) recordAiCall(viewer.companyId, { purpose: "assist", model: out.model, tokensIn: out.tokensIn, tokensOut: out.tokensOut, latencyMs: Date.now() - started, at: new Date(started) });
        }
        send("done", out.blocked
          ? { turnId, blocked: true, reason: out.reason, text: "", sources: [], unsourced: true, retentionDays }
          : { turnId, blocked: false, text: out.answer.text, sources: shown(out.answer.cited), unsourced: out.answer.unsourced, retentionDays });
      } catch (err) {
        console.error("[assist]", tenant.slug, err instanceof Error ? err.message : err);
        send("error", { message: "The assistant could not answer just now. You can still raise it." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(body, {
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}
