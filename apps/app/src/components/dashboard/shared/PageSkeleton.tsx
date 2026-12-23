"use client";
// What every page shows before its content: grey boxes in the shape of the view, as quiet as the view (DESIGN_RULES §9). Used twice -
// by Next's loading.tsx while the route streams in, and by each view while it waits for `ready`
// (the browser's persisted state), so a page never sits empty or half-rendered.
//
// No data, no context: this has to render outside WorkspaceProvider (src/app/[company]/loading.tsx).
// One shape per view family in Skeleton*.tsx next to it, built from SkeletonCard, SkeletonRows and SkeletonLines.
import { usePathname } from "next/navigation";
import { useT } from "@/i18n/client";
import styles from "./PageSkeleton.module.css";
import { SkeletonDashboard } from "./SkeletonDashboard";
import { SkeletonDetail } from "./SkeletonDetail";
import { SkeletonInbox } from "./SkeletonInbox";
import { SkeletonList } from "./SkeletonList";
import { SkeletonOverview } from "./SkeletonOverview";
import { SkeletonRaise } from "./SkeletonRaise";
import { SkeletonSettings } from "./SkeletonSettings";

export type SkeletonKind = "list" | "overview" | "inbox" | "raise" | "dashboard" | "detail" | "settings";

/** The view family for an app path (relative to /[company]) - what loading.tsx outside the shell uses. */
export function skeletonKindFor(appPath: string): SkeletonKind {
  const p = appPath === "/" ? "/raise" : appPath;
  if (p.startsWith("/dashboard") || p.startsWith("/manager")) return "overview"; // the Dashboard (the manager home)
  if (p.startsWith("/leader") || p === "/inbox") return "inbox";
  if (p.startsWith("/raise")) return "raise";
  if (p.startsWith("/overview") || p === "/feed") return "dashboard"; // the Feed, the Overview table
  if (p.startsWith("/cases/") || p === "/idea") return "detail"; // an idea's one page
  if (p.startsWith("/settings")) return "settings";
  return "list";
}

const APP_ROUTES = new Set(["manager", "leader", "raise", "dashboard", "overview", "cases", "settings", "problems", "idea", "ideas", "collaboration", "progress", "team", "inbox", "feed", "projects", "decisions", "profile", "reports", "people"]);

/**
 * Same, from the browser's pathname, which is /acme/leader in path mode and /leader in subdomain
 * mode (the proxy rewrites the slug in; usePathname never sees it). A first segment that is an
 * app route means there is no slug to skip.
 */
export function skeletonKindForPathname(pathname: string): SkeletonKind {
  const segs = pathname.split("/").filter(Boolean);
  const app = APP_ROUTES.has(segs[0]) ? segs : segs.slice(1);
  return skeletonKindFor("/" + app.join("/"));
}

// `delay`: stay invisible for the first 400ms, so a fast answer never flashes the skeleton. Only for
// waits that start on an already drawn page (a fetch, a Suspense inside the view). Not for a view
// waiting for hydration: on a page load it replaces the skeleton loading.tsx was already showing, so
// a delay there blanks the page for 400ms and the boxes come back - the page seems to load twice.
// CSS-only, so it runs pre-hydration.
export function PageSkeleton({ kind: asked = "list", delay = false }: { kind?: SkeletonKind; delay?: boolean }) {
  const t = useT();
  // A view that waits for its data asks for a general shape ("list", "dashboard"). Where the address says more - the
  // Dashboard's tiles, an idea's page - the skeleton follows the address, so it has the shape loading.tsx just showed.
  const here = skeletonKindForPathname(usePathname() ?? "");
  const kind = (asked === "list" || asked === "dashboard") && (here === "overview" || here === "detail") ? here : asked;
  const body =
    kind === "overview" ? <SkeletonOverview /> :
    kind === "inbox" ? <SkeletonInbox /> :
    kind === "raise" ? <SkeletonRaise /> :
    kind === "dashboard" ? <SkeletonDashboard /> :
    kind === "detail" ? <SkeletonDetail /> :
    kind === "settings" ? <SkeletonSettings /> :
    <SkeletonList />;
  return (
    <div className={kind === "raise" ? styles.raise : styles.page} data-delay={delay || undefined} role="status" aria-busy="true" aria-live="polite">
      <span className={styles.sr}>{t("common.loading")}</span>
      {body}
    </div>
  );
}
