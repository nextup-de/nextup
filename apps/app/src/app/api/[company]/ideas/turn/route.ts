// POST /api/[company]/ideas/turn - one message in the idea studio (docs/IDEAS.md).
//
// The message is added to the idea, the model reads the idea (the five dials, what it found, what is
// still open) and the coach answers from that reading. With no model, or when it fails, the keyword
// benchmark and the offline coach answer instead, and the page says so. Same rules as the assistant
// route next door: the company comes from the URL and must match the viewer; nothing from the body
// names a company or a person.
//
//   server mode   a session and a database: `draftId` names the viewer's own draft; both turns
//                 and the score are stored. The model (Bedrock) coaches when the assistant gate
//                 allows it; otherwise the offline coach does.
//   local demo    no database: the browser keeps the draft and sends its turns along; nothing
//                 is stored here and only the offline coach answers.
//   the brain     where the stack runs it (BRAIN_URL), it reads the idea and coaches on every message,
//                 in either mode, unless the company switched the assistant off. The data-processing
//                 gate (purpose coach) applies like everywhere else. No answer in time, or any
//                 error, and the coach above answers instead. BRAIN_TIMEOUT_MS is per call, so a
//                 turn with the brain can take twice that before the coach above takes over.
//
// Whatever fails, and when the author has left, the message and a reply are stored; `error` only says
// the turn could not be stored.
//
// The comparison with earlier cases only uses the ones the viewer may open, and the model writes in
// the language of the page.
//
// Events:  status {step}                                        the brain is working: "reading", then "coaching"
//          scores {overall, parts, sameAs, threshold, delta,    the reading (null: none) and the benchmark
//                  replies, reading}                            after this message, and suggested answers
//          replies {replies}                                    the suggested answers again, with the
//                                                               brain's own guess first (brain only)
//          stage  {by: brain | model | offline}                 which coach is answering now - the wait the
//                                                               raise page's orb shows and times (features/ideas/progress)
//          text   {text}                                        the coach so far (replace)
//          done   {text, overall}
//          error  {message}
import { z } from "zod";
import { findTenant, peopleOf, type Tenant } from "@/server/tenant";
import { getViewerFor, type Viewer } from "@/features/auth/session";
import type { Locale } from "@/i18n";
import { getLocale } from "@/i18n/server";
import { assist } from "@/features/assist";
import { aiGate } from "@/features/ai/gate";
import { aiSettings } from "@/features/ai/settings";
import { stripTags } from "@/features/assist/check";
import { companyBrief, hasKnowledge, rowsFromSeed, type Knowledge } from "@/features/knowledge";
import { DEFAULT_PUBLISH_THRESHOLD, deltas, type Benchmark, type BenchmarkContext } from "@/features/ideas/benchmarks";
import { coachText, withCoachSuggestion } from "@/features/ideas/brain-coach";
import { coachBrief, coachMock, ideaFromTurns, IDEA_PROMPT_VERSION } from "@/features/ideas/coach";
import { withoutSkipped } from "@/features/ideas/raise";
import { MAX_TURN, MAX_TURNS, scoreDraft } from "@/features/ideas/drafts";
import { newestReading, overallDelta, readingBrief, readingReply, type Reading } from "@/features/ideas/reading";
import { suggestReplies } from "@/features/ideas/replies";
import { hasDatabase } from "@/lib/db/client";
import { loadAssistSettings, type AssistSettings } from "@/lib/db/assist";
import { loadAiSettings, type LoadedAi } from "@/lib/db/ai";
import { loadAiBudget } from "@/lib/db/ai-usage";
import { recordAiCall } from "@/server/ai/record-call";
import { addTurns, loadPublishThreshold } from "@/lib/db/ideas";
import { getDraft } from "@/server/read-models/idea-draft";
import { loadKnowledge, loadProfile } from "@/lib/db/knowledge";
import { searchDocumentsFor } from "@/server/assist-search";
import { benchmarksOf, loadIdeaCompany, type IdeaCompany } from "@/server/ideas";
import { BODY_MAX, readJson } from "@/server/request-body";
import { clientKey, throttle } from "@/server/throttle";
import { streamingFor } from "@/server/ai";
import { DEFAULT_CEILING } from "@/features/assist/classify";
import { policyFor } from "@/config/stages";
import { askBrainCoach, askBrainRead, brainConfigured } from "@/server/brain";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ company: string }> };
type Turn = { role: "user" | "assistant"; text: string };

const Body = z.object({
  text: z.string().trim().min(3).max(MAX_TURN),
  draftId: z.string().min(1).max(64).optional(),
  // Local demo only - in server mode the stored draft is the truth and these are ignored.
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(MAX_TURN * 2) })).max(MAX_TURNS).default([]),
  affected: z.array(z.string().min(1).max(120)).max(50).default([]),
  attachments: z.number().int().min(0).max(4).default(0),
  // The questions the author answered "not sure" to (the raise page's rail): the coach does not ask them again.
  skip: z.array(z.string().min(1).max(300)).max(20).default([]),
});

const json = (body: Record<string, unknown>, status: number) => Response.json(body, { status });
const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

type Input = z.infer<typeof Body>;
type Send = (event: string, data: unknown) => void;

/** The idea as it stands before this message: the stored draft in server mode, what the browser sent in the local demo. */
type Before = { before: Turn[]; affected: string[]; attachments: number; threshold: number; previous: Reading | null };

async function ideaBefore(viewer: Viewer | null, body: Input): Promise<Before | Response> {
  if (!viewer) return { before: body.history, affected: body.affected, attachments: body.attachments, threshold: DEFAULT_PUBLISH_THRESHOLD, previous: null };
  if (!body.draftId) return json({ error: "No draft." }, 400);
  const d = await getDraft(viewer.companyId, viewer.userId, body.draftId);
  if (!d || d.status !== "draft") return json({ error: "This draft is no longer open." }, 404);
  if (d.turns.length + 2 > MAX_TURNS) return json({ error: "This draft is long enough - publish it or start a new one." }, 400);
  return {
    before: d.turns.map(({ role, text }) => ({ role, text })),
    affected: d.affected,
    attachments: d.attachments,
    threshold: await loadPublishThreshold(viewer.companyId),
    previous: newestReading(d.turns),
  };
}

/** Who may coach: a model only where the assistant is allowed to answer for this company, with its audit trail; the brain per its gate. */
async function coaches(tenant: Tenant, viewer: Viewer | null) {
  const settings = viewer ? await loadAssistSettings(viewer.companyId) : null;
  const stage = tenant.stage ?? "demo";
  const ai: LoadedAi = viewer ? await loadAiSettings(viewer.companyId, stage) : { settings: aiSettings(null, process.env, stage), key: null };
  const budget = viewer ? await loadAiBudget(viewer.companyId) : null;
  const gate = aiGate({ stage, hasDatabase: viewer !== null, settings: ai.settings, dpaSignedAt: settings?.dpaSignedAt ?? null, purpose: "coach", assistantOn: settings?.enabled ?? false, aiRouting: false, budget, stackBrain: brainConfigured() });
  const useModel = viewer !== null && settings !== null && settings.enabled && gate.on && gate.settings.choice !== "mock" && gate.settings.choice !== "off";
  // The company's switch in /admin/knowledge turns the brain off. Real people (a real stage) need a
  // database and the switch on, like the assistant's gate.
  const useBrain = gate.on && brainConfigured() &&
    (policyFor(tenant.stage ?? "demo").demoData || (viewer !== null && (settings?.enabled ?? false)));
  return { settings, ai, gate, useModel, useBrain };
}

/** Everything one turn works from, worked out before the stream starts. */
type TurnRun = Before & Awaited<ReturnType<typeof coaches>> & {
  tenant: Tenant;
  viewer: Viewer | null;
  body: Input;
  locale: Locale;
  company: IdeaCompany;
  ctx: BenchmarkContext;
  after: Turn[];
  prev: Benchmark | null;
  now: Benchmark;
  askNow: Benchmark;
  brief: string;
  replies: ReturnType<typeof suggestReplies>;
};

/** The company's model answers, streaming its checked text; null when it was blocked or failed (the offline reply stands). */
async function modelReply(t: TurnRun, viewer: Viewer, settings: AssistSettings, reading: Reading | null, send: Send, signal: AbortSignal): Promise<{ text: string; model: string } | null> {
  const { tenant, body } = t;
  try {
    const { seed } = t.company;
    let knowledge: Knowledge = await loadKnowledge(viewer.companyId);
    if (!hasKnowledge(knowledge)) {
      let n = 0;
      knowledge = rowsFromSeed(seed, seed.goals, () => "k" + ++n);
    }
    const profile = await loadProfile(viewer.companyId);
    const people = [
      ...seed.people.map((p) => ({ name: p.name, role: p.role })),
      ...(await peopleOf(tenant)).map((u) => ({ name: u.name, role: "a colleague" })),
    ];
    const asked = Date.now();
    const out = await assist({
      question: body.text,
      history: t.before,
      ctx: { knowledge, profile, ceiling: settings.ceiling, searchDocuments: searchDocumentsFor(viewer, settings.ceiling) },
      prompt: { companyName: tenant.name, brief: companyBrief(knowledge, profile), rules: settings.rules, coach: reading ? readingBrief(reading, t.threshold) : t.brief },
      redaction: { people, patterns: settings.patterns },
      provider: streamingFor(t.ai.settings, t.ai.key),
      onChecked: (c) => send("text", { text: c.text }),
      signal,
    });
    // Blocked (above the classification ceiling): the offline coach still answers - it sends nothing anywhere.
    if (out.blocked) return null;
    // The idea turn keeps no tokens, so the call is counted here, or the monthly budget never sees it.
    recordAiCall(viewer.companyId, { purpose: "coach", model: out.model, tokensIn: out.tokensIn, tokensOut: out.tokensOut, latencyMs: Date.now() - asked });
    return { text: out.answer.text, model: out.model };
  } catch (err) {
    // The offline reply above stands; the text event below replaces whatever had streamed.
    console.error("[ideas]", tenant.slug, "model failed", err instanceof Error ? err.name : "failed");
    return null;
  }
}

/** One turn on the stream: the reading, the scores, the coach's reply, then the stored turns. */
async function runTurn(t: TurnRun, send: Send, signal: AbortSignal) {
  const { tenant, viewer, body, affected, attachments, threshold, previous, after, prev, now, replies, settings, gate, ai } = t;
  const policy = { patterns: settings?.patterns ?? [], ceiling: settings?.ceiling ?? DEFAULT_CEILING };
  const idea = ideaFromTurns(after);
  // Nothing else reaches the page until the model has read the idea: tens of seconds on a CPU server.
  if (t.useBrain) send("status", { step: "reading" });
  const reading = t.useBrain
    ? await askBrainRead(gate, tenant.slug, { idea, affected: affected.length, attachments, skip: body.skip, previous, company: t.company, locale: t.locale }, policy, signal, { key: ai.key })
    : null;
  const overall = reading?.overall ?? now.overall;
  const benchDelta = deltas(prev, now);
  const delta = prev ? { ...benchDelta, overall: overallDelta(benchDelta.overall, reading, previous) } : null;
  send("scores", { overall, parts: now.parts, sameAs: now.sameAs, threshold, delta, replies, reading });

  // prev as it was: after a "not sure" the coach asks the next question fresh, not "I still need this".
  let reply = reading ? readingReply(reading) : coachMock(prev, t.askNow, threshold, body.text, 0, t.locale); // the raise page shows no suggested answers, so the coach does not point to them; the viewer's locale, as the benchmarks were made in it
  let model = "mock", promptVersion = IDEA_PROMPT_VERSION;
  const ask = reading !== null && !signal.aborted;
  if (ask) send("status", { step: "coaching" });
  send("stage", { by: ask ? "brain" : t.useModel ? "model" : "offline" });
  const coached = ask
    ? await askBrainCoach(gate, tenant.slug, { idea, turns: after, reading, company: t.company, locale: t.locale }, policy, signal, { key: ai.key })
    : null;
  const coachedText = coached ? coachText(coached) : "";
  if (coached && coachedText) {
    reply = coachedText;
    model = coached.model;
    promptVersion = coached.version;
    const offered = withCoachSuggestion(coached, { text: idea.text, affected, attachments }, now, t.ctx, replies);
    if (offered[0] !== replies[0]) send("replies", { replies: offered });
  } else if (t.useModel && viewer && settings && !signal.aborted) {
    if (ask) send("stage", { by: "model" }); // the brain had no answer in time: the model takes over
    const answered = await modelReply(t, viewer, settings, reading, send, signal);
    if (answered) ({ text: reply, model } = answered);
  }
  send("text", { text: reply });

  if (viewer && body.draftId) {
    const saved = await addTurns(viewer.companyId, viewer.userId, body.draftId, [
      { role: "user", text: body.text },
      { role: "assistant", text: stripTags(reply), overall, model, promptVersion, reading },
    ], { title: idea.title, overall, scores: now.parts });
    // Closed while the model worked (discarded or published in another tab).
    if (!saved) { send("error", { message: "This draft is no longer open." }); return; }
  }
  send("done", { text: reply, overall });
}

export async function POST(request: Request, { params }: Ctx) {
  const { company } = await params;
  const tenant = await findTenant(company);
  if (!tenant) return json({ error: "Unknown company." }, 404);

  const viewer = hasDatabase() ? await getViewerFor(tenant.slug) : null;
  if (hasDatabase() && process.env.AUTH_SECRET && !viewer) return json({ error: "Sign in first." }, 401);

  const who = viewer?.userId ?? (await clientKey());
  const slow = (await throttle("ideaTurn", tenant.slug + ":" + who)) ?? (await throttle("ideaTurnAll", tenant.slug));
  if (slow) return json({ error: slow }, 429);

  const sent = await readJson(request, BODY_MAX.ideaTurn);
  if (!sent.ok && sent.reason === "too-large") return json({ error: "This message is too long." }, 413);
  const parsed = Body.safeParse(sent.ok ? sent.value : null);
  if (!parsed.success) return json({ error: "Write a few words about the idea." }, 400);
  const body = parsed.data;

  const was = await ideaBefore(viewer, body);
  if (was instanceof Response) return was;
  const { before, affected, attachments, threshold } = was;

  const locale = await getLocale();
  // The log is read and reduced once per message; the benchmark, the brain's reading and its coach all work from it.
  const ideaCompany = await loadIdeaCompany(tenant.slug, viewer);
  const ctx = benchmarksOf(ideaCompany);
  const after: Turn[] = [...before, { role: "user", text: body.text }];
  const prev = before.some((t) => t.role === "user") ? scoreDraft({ turns: before, affected, attachments }, ctx, locale) : null;
  const now = scoreDraft({ turns: after, affected, attachments }, ctx, locale);
  // The coach asks from the benchmark without the skipped questions; the scores sent are the full ones.
  const askNow = withoutSkipped(now, body.skip);
  const brief = coachBrief(askNow, threshold);
  const replies = suggestReplies({ text: ideaFromTurns(after).text, affected, attachments }, now, ctx, locale);
  const run: TurnRun = { ...was, ...(await coaches(tenant, viewer)), tenant, viewer, body, locale, company: ideaCompany, ctx, after, prev, now, askNow, brief, replies };

  const encoder = new TextEncoder();
  const left = new AbortController(); // the author is gone: no more model calls and nothing more to send
  const signal = AbortSignal.any([request.signal, left.signal]);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => { if (!signal.aborted) controller.enqueue(encoder.encode(sse(event, data))); };
      try {
        await runTurn(run, send, signal);
      } catch (err) {
        console.error("[ideas]", tenant.slug, err instanceof Error ? err.message : err);
        send("error", { message: "The coach could not answer just now. Your idea is still here." });
      } finally {
        if (!left.signal.aborted) controller.close();
      }
    },
    cancel() { left.abort(); },
  });

  return new Response(stream, {
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}
