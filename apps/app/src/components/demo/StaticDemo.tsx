"use client";
// The static demo's frame (app/demo, docs/IDEAS.md "The demo page"): the app's own provider and shell
// over its own seed (features/demo/static-demo.ts), in local mode - no company, no session, no database.
// The event log, the idea drafts and the screenshots live in this browser only, under the slug "demo".
// The dev panel is on: "Viewing as" switches person in this browser, "Reset demo" goes back to the seed.
//
// Every visit starts from the seed: what was raised on the last visit is wiped when the page loads,
// before anything reads it, and everyone's earlier chats with the coach are put back. Module code
// runs once per page load, not on client-side navigation, so going from the raise page to the
// dashboard keeps what was just published.
import { useT } from "@/i18n/client";
import type { TenantInfo } from "@/components/workspace/types";
import { SimpleShell } from "@/components/shell/SimpleShell";
import { staticDemoDrafts } from "@/features/demo/static-demo";
import type { Seed } from "@/features/company/types";
import { clearPrefs } from "@/lib/browser-prefs";
import { resetLog } from "@/lib/local-log";
import { draftScope, localDrafts } from "@/components/ideas/studio/localDrafts";
import { clearShots } from "@/lib/shots";
import { clearDemoSwitch } from "./demoSwitch";
import { DemoWorkspace } from "./DemoWorkspace";
import { DevPanel } from "./DevPanel";

const SLUG = "demo";

if (typeof window !== "undefined") {
  resetLog(SLUG);
  clearPrefs(SLUG);
  clearDemoSwitch(SLUG);
  for (const [owner, drafts] of Object.entries(staticDemoDrafts(new Date()))) localDrafts.replace(draftScope(SLUG, owner), drafts);
  clearShots(SLUG);
}

// `prefix`: "/demo", or "" on a stack that is the demo (features/tenant/urls staticDemoPrefix).
export function StaticDemo({ seed, prefix, children }: { seed: Seed; prefix: string; children: React.ReactNode }) {
  const t = useT();
  const tenant: TenantInfo = {
    slug: SLUG,
    prefix,
    name: t("demo.company"),
    // The static demo has no person page.
    personLinks: {},
    demoTools: true,
    demoDataDefault: true,
    // No flags: the demo shows everything built - every flag has its demo default, on. The pinned
    // interview stack (demo.sellux.ch) changes only when Kevin promotes it (deploy.sh promote demo).
  };
  return (
    <DemoWorkspace tenant={tenant} seed={seed}>
      <SimpleShell tools={<DevPanel />}>{children}</SimpleShell>
    </DemoWorkspace>
  );
}
