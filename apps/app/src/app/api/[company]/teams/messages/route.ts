// The Teams bot endpoint. The Bot Framework POSTs every activity here with a Bearer token;
// everything - token, tenant, Teams switch, dispatch - is server/teams/bot.ts's job.
//
//   POST /api/[company]/teams/messages
import { hasDatabase } from "@/lib/db/client";
import { readJson } from "@/server/request-body";
import { handleActivity } from "@/server/teams/bot";

export const dynamic = "force-dynamic";

/** An activity is a few ids and a short text; a card submit adds a form. Never a file. */
const MAX_BODY = 256 * 1024;

type Ctx = { params: Promise<{ company: string }> };

export async function POST(request: Request, { params }: Ctx) {
  const { company } = await params;
  if (!hasDatabase()) return Response.json({ error: "No database configured." }, { status: 503 });

  const body = await readJson(request, MAX_BODY);
  if (!body.ok && body.reason === "too-large") return Response.json({ error: "Too large." }, { status: 413 });

  const result = await handleActivity(company, body.ok ? body.value : null, request.headers.get("authorization"));
  return result.body === undefined ? new Response(null, { status: result.status }) : Response.json(result.body, { status: result.status });
}
