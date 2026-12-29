// The only two endpoints anything outside the app may use (docs/INTEGRATIONS.md).
//
//   GET  /api/[company]/events?since=<seq>&limit=<n>   n8n polls; returns events after the cursor
//   POST /api/[company]/events                          n8n appends; actor is forced to system:n8n
//
// Thin by design: read params, verify the token, hand off to features/integrations (pure) and
// lib/db. Note the proxy's matcher excludes /api, so these are never host-rewritten - the API is
// always path-addressed and authenticates by bearer token, never by cookie.
import { companyBySlug, findCompanyBySlug } from "@/lib/db/companies";
import { hasDatabase } from "@/lib/db/client";
import { closedTargets } from "@/server/audience";
import { appendEventRow, eventsAfter, hasIdemKey, loadLogAround } from "@/lib/db/events";
import { relabelRows } from "@/lib/db/pseudonymise";
import { hitShared } from "@/lib/db/rate-limit";
import { markTokenUsed, resolveToken } from "@/lib/db/tokens";
import {
  bearerFrom,
  mayAppendToCase,
  maySystemAppend,
  parseCursor,
  parseInbound,
  parseLimit,
  SYSTEM_ACTOR,
  hasScope,
  type Inbound,
} from "@/features/integrations";
import { isBetweenTwo } from "@/features/cases/between-two";
import { cursorOf, logFromRows, needsProjectsFlag } from "@/features/cases/persist";
import { reduce } from "@/features/cases/reducer";
import { seedFor } from "@/server/company-seed";
import { storable } from "@/server/actions/append/storable";
import { isEnabled } from "@/server/flags";
import { BODY_MAX, readJson } from "@/server/request-body";
import { RULES } from "@/server/throttle";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  Response.json(body as Record<string, unknown>, { status });

type Ctx = { params: Promise<{ company: string }> };

/** Shared auth: 401 for no/unknown token, 403 for a token belonging to another company, 429 over the token's limit. */
async function authorise(request: Request, slug: string, needed: "events:read" | "events:write") {
  if (!hasDatabase()) return { error: json({ error: "No database configured." }, 503) };

  const raw = bearerFrom(request.headers.get("authorization"));
  if (!raw) return { error: json({ error: "Missing bearer token." }, 401) };

  const token = await resolveToken(raw);
  if (!token) return { error: json({ error: "Unknown or expired token." }, 401) };

  // The check docs/INTEGRATIONS.md calls out by name: company A's token against company B is a
  // 403, and that is a test.
  if (token.companySlug !== slug) {
    return { error: json({ error: "This token belongs to a different company." }, 403) };
  }
  if (!hasScope(token.scopes, needed)) {
    return { error: json({ error: `Token is missing the ${needed} scope.` }, 403) };
  }
  // The same budget as API v1, per token: one token has one limit, whichever address it calls.
  const verdict = await hitShared(`apiV1|${token.id}`, RULES.apiV1, Date.now());
  if (!verdict.ok) {
    return { error: Response.json({ error: "Too many requests." }, { status: 429, headers: { "retry-after": String(verdict.retryAfterSeconds) } }) };
  }
  return { token };
}

export async function GET(request: Request, { params }: Ctx) {
  const { company } = await params;
  const auth = await authorise(request, company, "events:read");
  if ("error" in auth) return auth.error;

  const url = new URL(request.url);
  const since = parseCursor(url.searchParams.get("since"));
  const limit = parseLimit(url.searchParams.get("limit"));

  const row = await companyBySlug(company, { id: true, demoDay: true });
  if (!row) return json({ error: "No such company." }, 404);

  const rows = await eventsAfter(row.id, since, limit);

  await markTokenUsed(auth.token.id, auth.token.companyId);
  // A case whose raiser chose who sees it stays inside the app, and so does a conversation between two people: a token is
  // neither of them. The cursor still moves past their events.
  const closed = await closedTargets(row.id);
  const open = rows.filter((r) => !(r.targetId && closed.has(r.targetId)) && !isBetweenTwo(r));
  // The user id only finds the pseudonym: it does not go out.
  const named = (await relabelRows(row.id, open)).map((r) => ({ ...r, actorUserId: null }));
  const log = logFromRows(named, row.demoDay);

  return json({
    slug: company,
    day: log.day,
    cursor: cursorOf(rows, since),
    count: open.length,
    events: open.map((r, i) => ({ seq: r.seq, ...log.events[i] })),
  });
}

/**
 * Why this event may not be stored, or null. It is only about a case, or a project and a step, that exists and that a token may
 * know of: what GET leaves out answers like something that is not there. And everyone must still be able to read the log with it.
 */
async function refusalFor(companyId: string, slug: string, ev: Inbound, id: string): Promise<string | null> {
  const about = ev.type.startsWith("project.") ? "project" : "case";
  if (ev.target === null || (await closedTargets(companyId)).has(ev.target)) return `No such ${about}.`;
  // Only the part of the log that decides this target: the same state for it as the whole log (lib/db/events.ts
  // loadLogAround, the rule the app's own appendEventAction checks against).
  const seed = await seedFor(slug);
  if (!seed) return `No such ${about}.`;
  const pid = ev.payload.projectId;
  const log = await loadLogAround(companyId, seed, [ev.target, typeof pid === "string" ? pid : null]);
  const state = reduce(seed, log);
  const verdict = about === "project" ? maySystemAppend(ev, state) : mayAppendToCase(ev, state, seed.seats);
  if (!verdict.ok) return verdict.error;
  const stored = { id, type: ev.type, actor: SYSTEM_ACTOR, target: ev.target, payload: ev.payload };
  return storable(seed, log, stored) ? null : "The payload has a field of the wrong form.";
}

export async function POST(request: Request, { params }: Ctx) {
  const { company } = await params;
  const auth = await authorise(request, company, "events:write");
  if ("error" in auth) return auth.error;

  const body = await readJson(request, BODY_MAX.event);
  if (!body.ok) return body.reason === "too-large" ? json({ error: "Body is too large." }, 413) : json({ error: "Body is not valid JSON." }, 400);

  const parsed = parseInbound(body.value, request.headers.get("idempotency-key"));
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const tenant = await findCompanyBySlug(company);
  if (!tenant) return json({ error: "No such company." }, 404);

  // A replay is answered before the state is checked: a replayed project.step.added would
  // otherwise find its own step already there and be refused instead of being a duplicate.
  const key = parsed.event.idempotencyKey;
  if (key !== null && (await hasIdemKey(auth.token.companyId, key))) {
    await markTokenUsed(auth.token.id, auth.token.companyId);
    return json({ ok: true, duplicate: true }, 200);
  }

  const ev = parsed.event;
  // Behind the `projects` flag like in the app.
  if (needsProjectsFlag(ev.type, ev.payload) && !(await isEnabled(company, "projects"))) {
    return json({ error: "Projects are not switched on for this company." }, 403);
  }
  // The row id is derived from the idempotency key when there is one, so a replay collides on the primary key as well as on
  // the unique index. The company is part of it: two companies' connectors can send the same key (a Jira comment id from two
  // Jira sites).
  const event = {
    id: "e_n8n_" + (key !== null ? auth.token.companyId + "_" + key : crypto.randomUUID()),
    day: 0,
    type: ev.type,
    actor: SYSTEM_ACTOR,
    targetId: ev.target,
    payload: ev.payload,
  };
  const refusal = await refusalFor(tenant.id, company, ev, event.id);
  if (refusal !== null) return json({ error: refusal }, 409);

  const result = await appendEventRow(
    auth.token.companyId,
    event,
    { source: "n8n", idemKey: key },
  );

  if (!result.ok) return json({ error: result.error }, 500);
  await markTokenUsed(auth.token.id, auth.token.companyId);

  // A replay is a 200 with no new row, exactly as docs/INTEGRATIONS.md specifies.
  return json({ ok: true, duplicate: result.duplicate }, 200);
}
