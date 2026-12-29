// Authenticated shell: the chrome around every app page, and the one place the server hands the
// dashboard its data.
//
// With a session and a database this loads the company's event log from Postgres, so everyone
// looking at the company sees the same cases. Without one it falls back to the built-in demo
// seed and WorkspaceProvider keeps the log in localStorage - which is what makes `npm run dev` and
// the CI build work with no Postgres anywhere.
//
// The proxy already redirects an unauthenticated visitor, but the check is repeated here: a proxy
// is routing, not a security boundary, and this layout is what actually hands over the data.
import { notFound, redirect } from "next/navigation";
import { companyPrefix } from "@/features/tenant/urls";
import { findTenant, peopleOf, personOf } from "@/server/tenant";
import { seedFor } from "@/server/company-seed";
import { getViewerFor, type Viewer } from "@/features/auth/session";
import { changeMarkFor } from "@/lib/db/viewer-changes";
import { pageStampFor, shellDataFor, shellStampFor } from "@/server/shell-data";
import { hasDatabase, orDemo } from "@/lib/db/client";
import { consoleHrefFor, personLinksFor } from "@/server/read-models/people";
import { pseudonymLabelsFor } from "@/lib/db/pseudonymise";
import { policyFor } from "@/config/stages";
import { flagsFor } from "@/server/flags";
import type { ViewerInfo } from "@/components/workspace/types";
import { DemoWorkspace } from "@/components/demo/DemoWorkspace";
import { DevPanel } from "@/components/demo/DevPanel";
import { WorkspaceProvider } from "@/components/workspace/WorkspaceProvider";
import { SimpleShell } from "@/components/shell/SimpleShell";
import { noticeView } from "@/features/notify/notices";
import { listNotices } from "@/lib/db/notices";
import { ReportButton } from "@/components/report/ReportButton";
import { reportTicket } from "@/server/actions/tickets";
import { reportScreenshotsAllowed } from "@/server/actions/settings/privacy";

export default async function AppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ company: string }>;
}) {
  const { company } = await params;
  // Nested layouts render in parallel, so the parent's notFound() does not stop this one.
  // Every stray single-segment URL (/favicon.ico, typos) lands here - 404 it ourselves.
  const tenant = await findTenant(company);
  if (!tenant) notFound();

  const [fullSeed, flags] = await Promise.all([seedFor(tenant.slug), flagsFor(tenant.slug)]);

  // Server mode only when there is both a database and a session for THIS company.
  let viewer = hasDatabase() ? await getViewerFor(tenant.slug) : null;
  if (hasDatabase() && process.env.AUTH_SECRET && !viewer) {
    redirect(prefixFor(tenant.slug) + "/login");
  }

  // Server mode ships only what this viewer may open (server/shell-data.ts).
  const who = viewer;
  // Read before the log, never with it: what is written in between must look new to the tab's first poll.
  const heldBy = async (v: Viewer) => {
    const stamp = await shellStampFor(v, fullSeed);
    return { stamp, page: await pageStampFor(v, stamp), mark: await changeMarkFor(v.companyId, v.userId) };
  };
  const held = who ? await orDemo(() => heldBy(who), () => undefined) : undefined;
  const { log: initialLog, seed } = who ? await shellDataFor(who, fullSeed) : { log: null, seed: fullSeed };
  // Postgres went away between the checks above and this read: show the demo, not a 500.
  if (!hasDatabase()) viewer = null;

  // A demo company's people are ours, and the dev panel needs all of them to switch between. A
  // real company's staff list and addresses stay in the database: the browser gets the viewer only.
  const demoTools = policyFor(tenant.stage ?? "demo").switchPerson;
  const viewerId = viewer?.userId;
  const people = await orDemo(async () => {
    if (demoTools) return peopleOf(tenant);
    const own = viewerId ? await personOf(tenant, viewerId) : null;
    return own ? [own] : [];
  }, () => (demoTools ? peopleOf({ ...tenant, id: undefined }) : [])); // without a database: the built-in demo's people

  const viewerInfo: ViewerInfo | null = viewer
    ? {
        userId: viewer.userId,
        name: viewer.name,
        handle: viewer.handle,
        role: viewer.role,
        line: people.find((u) => u.id === viewer.userId)?.dept,
      }
    : null;

  // Who has a person page: user id -> display label. Empty without a database or a viewer.
  // Former members: user id -> pseudonym, so old events show the label they have now.
  const viewerCompanyId = viewer?.companyId;
  const [personLinks, actorLabels] = viewerCompanyId
    ? await Promise.all([orDemo(() => personLinksFor(viewerCompanyId), () => ({})), orDemo(() => pseudonymLabelsFor(viewerCompanyId), () => ({}))])
    : [{}, {}];

  const consoleHref = who && viewerCompanyId ? await orDemo(() => consoleHrefFor(viewerCompanyId, who.userId), () => null) : null;
  // The bell's notices (Paper "Notifications · interactions"): the viewer's in-app ones, newest first; none in a demo without a database.
  const notices = who && viewerCompanyId ? await orDemo(async () => (await listNotices(viewerCompanyId, who.userId, { limit: 30 })).map(noticeView), () => undefined) : undefined;

  // The one place a company meets the demo: in stage demo its workspace has the demo plugged in. Everybody else's has none of it.
  const Workspace = demoTools ? DemoWorkspace : WorkspaceProvider;
  return (
    <Workspace
      tenant={{
        slug: tenant.slug,
        prefix: prefixFor(tenant.slug),
        name: tenant.name,
        users: people.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role })),
        personLinks,
        actorLabels,
        consoleHref,
        demoTools,
        demoDataDefault: process.env.DEMO_DATA_DEFAULT === "on",
        flags,
      }}
      seed={seed}
      initialLog={initialLog ?? undefined}
      viewer={viewerInfo}
      held={held}
    >
      <SimpleShell notices={notices} tools={demoTools ? <DevPanel /> : null}>{children}</SimpleShell>
      {/* The bug icon (docs/plans/2026-09-27_platform.md, "Tickets"): only where a report can be stored. */}
      {hasDatabase() && viewer ? (
        <ReportButton submit={reportTicket.bind(null, tenant.slug)} reportsHref={prefixFor(tenant.slug) + "/reports"} team={demoTools}
          screenshotsAllowed={reportScreenshotsAllowed.bind(null, tenant.slug)} />
      ) : null}
    </Workspace>
  );
}

/** Where the company IS the host (subdomain, single), links carry no slug. */
function prefixFor(slug: string): string {
  return companyPrefix(slug);
}
