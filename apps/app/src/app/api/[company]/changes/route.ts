// GET /api/[company]/changes - the signed-in viewer's change mark (lib/db/viewer-changes.ts), as plain text; with ?all, a space and the
// stamp of everything else on the page after it (server/shell-data.ts).
//
// An open tab compares it with the one its page came with. It says that something this viewer may already open has
// changed, not what, and it is worked out for the session's own person and company only: any other company is the same
// 404 as no session.
import { getViewerFor } from "@/features/auth/session";
import { hasDatabase } from "@/lib/db/client";
import { changeMarkFor } from "@/lib/db/viewer-changes";
import { seedFor } from "@/server/company-seed";
import { pageStampFor, shellStampFor } from "@/server/shell-data";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ company: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const { company: slug } = await params;
  const viewer = hasDatabase() ? await getViewerFor(slug) : null;
  if (!viewer) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  const all = new URL(request.url).searchParams.has("all");
  const pageStamp = async () => pageStampFor(viewer, await shellStampFor(viewer, await seedFor(slug)));
  const [mark, page] = await Promise.all([changeMarkFor(viewer.companyId, viewer.userId), all ? pageStamp() : null]);
  return new Response(page === null ? mark : `${mark} ${page}`, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
