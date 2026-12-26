// What the routes that answer with an assistant share (api/[company]/assist and /ideas/turn): who asks and what they
// sent, what may answer them, and the stream of events the answer goes out on. Not a "use server" module: route glue.
import type { z } from "zod";
import { getViewerFor, type Viewer } from "@/features/auth/session";
import { aiGate, type AiGate } from "@/features/ai/gate";
import { aiSettings } from "@/features/ai/settings";
import { loadAiSettings, type LoadedAi } from "@/lib/db/ai";
import { loadAiBudget } from "@/lib/db/ai-usage";
import { loadAssistSettings, type AssistSettings } from "@/lib/db/assist";
import { hasDatabase } from "@/lib/db/client";
import { brainTarget } from "@/server/ai/brain-health";
import { readJson } from "@/server/request-body";
import { findTenant, type Tenant } from "@/server/tenant";
import { clientKey, throttle, type Bucket } from "@/server/throttle";

export const json = (body: Record<string, unknown>, status: number) => Response.json(body, { status });

/** `viewer` is set in server mode: a database and a session for this company. Null is the local demo, or a stack without AUTH_SECRET. */
export type Asked<B> = { tenant: Tenant; viewer: Viewer | null; body: B };

/**
 * The request as the route may answer it, or the refusal: an unknown company (404), signed out where sign-in is set up
 * (401), too many tries of this person or the company (429), and a body too large (413) or of another shape (400).
 */
export async function askedOf<S extends z.ZodType>(request: Request, company: string, o: {
  /** The tries per person and per company. */
  tries: [Bucket, Bucket];
  maxBytes: number;
  shape: S;
  says: { tooLong: string; unreadable: string };
}): Promise<Asked<z.output<S>> | Response> {
  const tenant = await findTenant(company);
  if (!tenant) return json({ error: "Unknown company." }, 404);

  // The same line the app layout draws. Signed out with auth configured is a 401.
  const viewer = hasDatabase() ? await getViewerFor(tenant.slug) : null;
  if (hasDatabase() && process.env.AUTH_SECRET && !viewer) return json({ error: "Sign in first." }, 401);

  const who = viewer?.userId ?? (await clientKey());
  const slow = (await throttle(o.tries[0], tenant.slug + ":" + who)) ?? (await throttle(o.tries[1], tenant.slug));
  if (slow) return json({ error: slow }, 429);

  const sent = await readJson(request, o.maxBytes);
  if (!sent.ok && sent.reason === "too-large") return json({ error: o.says.tooLong }, 413);
  const parsed = o.shape.safeParse(sent.ok ? sent.value : null);
  if (!parsed.success) return json({ error: o.says.unreadable }, 400);
  return { tenant, viewer, body: parsed.data };
}

type Answers = { settings: AssistSettings | null; ai: LoadedAi; gate: AiGate };

/** The company's assistant settings (null in the local demo), its AI choice with the key, and whether a model may be called now. */
export async function answersFor(tenant: Tenant, viewer: Viewer | null, purpose: "assist" | "coach"): Promise<Answers> {
  const settings = viewer ? await loadAssistSettings(viewer.companyId) : null;
  const stage = tenant.stage ?? "demo";
  const ai: LoadedAi = viewer ? await loadAiSettings(viewer.companyId, stage) : { settings: aiSettings(null, process.env, stage), key: null };
  const budget = viewer ? await loadAiBudget(viewer.companyId) : null;
  const gate = aiGate({
    stage, hasDatabase: viewer !== null, settings: ai.settings, dpaSignedAt: settings?.dpaSignedAt ?? null, purpose,
    assistantOn: settings?.enabled ?? false, aiRouting: false, budget, stackBrain: brainTarget() !== null,
  });
  return { settings, ai, gate };
}

export type Send = (event: string, data: unknown) => void;

/**
 * Server-sent events: `run` sends them, and when it throws, the reader gets one `error` event with `failed`. `signal`
 * fires when the reader has left: no more model calls, and nothing more is sent.
 */
export function eventStream(
  request: Request, o: { log: string; slug: string; failed: string }, run: (send: Send, signal: AbortSignal) => Promise<void>,
): Response {
  const encoder = new TextEncoder();
  const left = new AbortController();
  const signal = AbortSignal.any([request.signal, left.signal]);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send: Send = (event, data) => {
        if (!signal.aborted) controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      try {
        await run(send, signal);
      } catch (err) {
        console.error(o.log, o.slug, err instanceof Error ? err.message : err);
        send("error", { message: o.failed });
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
