"use client";
// The case open on the dashboard (DashboardView): which one, its address, opening and closing it, Escape, the move to
// its project once it grew into one, and the pane rising in when it opens.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { useIdInUrl, useUrlId } from "@/lib/use-url-id";
import { ideaPagesId, useProjectPages } from "@/components/projects/projectPagesPreview";
import { isOpenDraft, onDraft, visibleProjectsFor } from "@/features/projects/views";
import { idViewerOf } from "@/components/projects/parts";
import { useIdeaEdits } from "./ideaEditsPreview";
import { useOpenItem } from "@/components/inbox/useOpenItem";
import { hasSetupIntent } from "@/lib/setup-intent";
import type { IdeaMode } from "./OverviewIdea";
import type { Menu } from "./dashboardList";

const EASE = "cubic-bezier(.2,.8,.2,1)";
// A phone gets its own case layout (OverviewPhone), like the inbox's IdeaDetailPhone.
const PHONE = "(max-width: 760px)";
const onPhoneChange = (fn: () => void) => { const m = window.matchMedia(PHONE); m.addEventListener("change", fn); return () => m.removeEventListener("change", fn); };
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);

type Opts = { caseId?: string; linkCases: boolean; inPage: boolean; menu: Menu; setMenu: (m: Menu) => void };

export function useDashboardCase({ caseId, linkCases, inPage, menu, setMenu }: Opts) {
  const ctx = useDemo();
  const { D, href, tenant, motion, flag } = ctx;
  const router = useRouter();
  // The open case: from /cases/<id> (linkCases) or from ?id=, which keeps it in the address after that.
  const urlId = useUrlId();
  const [sel, setSel] = useState<string | null>(caseId ?? urlId);
  const pathname = usePathname();
  const ideaPath = href("/idea");
  // Where the table is: the address this view opened on, or the table's home when it opened on an idea.
  // With projects on, ideas are no part of Projects (Kevin and Sam, 16 Nov 2026): an idea opened at its own address closes to
  // the Inbox, where ideas are decided. Without projects the table's home is /overview.
  const home = href(flag("projects") ? "/inbox" : "/overview");
  const [tablePath] = useState(() => (pathname === ideaPath ? home : pathname));
  useIdInUrl(linkCases ? null : sel, setSel, "id", linkCases ? undefined : { open: ideaPath, closed: tablePath });
  const [mode, setMode] = useState<IdeaMode>("idea");
  // The open idea's page the projects sidebar picked (&page=): its files, its chats, or one its people added; none is the overview.
  const pageParam = useSearchParams().get("page");
  const [ideaPages] = useProjectPages(tenant.slug, ideaPagesId(sel ?? "-"));
  const [ideaEdits, addIdeaEdits] = useIdeaEdits(tenant.slug, sel ?? "-"); // Affects and Context as edited (a stand-in)
  const [pg, setPg] = useState({ key: "", n: 1 }); // the page the table is on, forgotten when the list changes
  const paneRef = useRef<HTMLDivElement>(null);
  const prevSel = useRef<string | null>(null);
  const phone = useSyncExternalStore(onPhoneChange, () => window.matchMedia(PHONE).matches, () => false);
  const openCase = useCallback((id: string) => (linkCases ? router.push(href("/cases/" + id)) : setSel(id)), [linkCases, router, href]);
  const closeCase = useCallback(() => (linkCases ? router.push(home) : setSel(null)), [linkCases, router, home]);
  // An idea waiting on this person's desk (or asked of them) carries the same decision the inbox shows: yes, no, hand on,
  // ask (Kevin, 16 Nov 2026), in "Your move" (IdeaMove). Null for everyone else and for an idea drawn as a page of its project.
  const deskItem = useOpenItem(inPage ? null : sel, closeCase);

  // Escape closes the open menu, else the open case (popovers and inputs handle their own first).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (menu) setMenu(null);
      else if (sel && !inPage && !isTyping(e.target)) closeCase(); // as a project's page, the idea is not closed
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu, sel, closeCase, inPage, setMenu]);

  // An idea and its project are one thing with one address: an idea that got its yes opens as its project, whose
  // first page is this idea. Only for who may see the project; anyone else keeps the idea where it is.
  const grewInto = (() => {
    if (inPage || !flag("projects") || !sel) return null;
    const id = D.cases.find((x) => x.id === sel)?.decided?.projectId ?? null;
    // While its project is still being set up, the idea stays where the raiser and readers outside the draft follow it.
    const viewer = idViewerOf(ctx);
    const p = id ? visibleProjectsFor(ctx.S, viewer, ctx.demo).find((x) => x.id === id) : undefined;
    return p && (!isOpenDraft(p) || onDraft(p, viewer.userId)) ? p.id : null;
  })();
  // Right after this tab's own "Set up project" the move keeps the Set up window open (lib/setup-intent).
  useEffect(() => { if (grewInto) router.replace(href("/projects/" + grewInto + (hasSetupIntent(grewInto) ? "?setup=1" : ""))); }, [grewInto, router, href]);

  // Opening or switching: the pane scrolls to its top and rises in (the design's componentDidUpdate).
  useEffect(() => {
    const was = prevSel.current;
    prevSel.current = sel;
    const pane = paneRef.current;
    if (!sel || !pane || was === sel) return;
    pane.scrollTop = 0;
    if (!motion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    [...pane.children].forEach((el, k) => {
      el.getAnimations().forEach((a) => a.cancel());
      el.animate([{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: EASE, delay: 60 * k, fill: "backwards" });
    });
  }, [sel, motion]);

  return { sel, ideaPath, mode, setMode, pageParam, ideaPages, ideaEdits, addIdeaEdits, pg, setPg, paneRef, phone, openCase, closeCase, deskItem };
}
