"use client";
// The dashboard: the Claude Design handoff "Overview", its markup and classes 1:1 (dc-convert ->
// Overview.module.css). Closed, one table of problems and ideas - how long open, which of the five
// steps, whose desk, whose move it is. A row opens the case in place: the idea (OverviewIdea) and
// its chats (OverviewChats); ✕ or Escape puts the table back. A person's name opens their card.
// Rows are facts from dashboardRow() and features/overview/rows; an opened case shows its real
// comments and the raiser's versions, and a raiser with a question answers it through case.answered.
// The table pages 50 rows at a time.
// Who sees what (derive.visibleTo): an employee only what they raised; a team leader their own
// and their people's; a manager everything.
// `linkCases` (the static demo): every case has its own address, /cases/<id> - a row goes there, ✕ comes
// back - and that page is this view with `caseId` open. Otherwise the open case stays on this page and
// the address says what it is: /idea?id=<id>, the same page. Closing goes back to where the table was.
import { IdeaFolderView } from "@/components/projects/files/IdeaFolderView";
import { conversationsOf } from "@/features/cases/conversations";
import type { CaseStep } from "@/features/cases/steps";
import { formatEuro } from "@/i18n/format";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { useT } from "@/i18n/client";
import type { MessageKey, T } from "@/i18n";
import { visibleTo } from "@/components/dashboard/derive";
import { archiveLabel, inStatus, LIST_STATUSES, type ListStatus } from "@/features/cases/discussion";
import { initialsOf } from "@/components/dashboard/leader/IdeaParts";
import type { ReducedCase } from "@/features/cases/reducer";
import { dashboardRow, OVERVIEW_STEP_COUNT, overviewStepLabels, overviewSteps, raisedWith, type DashRow, type OverviewStatus } from "@/features/cases/rows";
import { chatsSeen, commentsOn, onDeskOf, rescoresOn } from "@/features/cases/selectors";
import { deskThread } from "@/features/cases/thread";
import { briefForCase, extOf } from "@/features/ideas/brief";
import { deskLabel, openSince, pageOf, type DeskLabel } from "@/features/overview/rows";
import { personHref } from "@/features/people/links";
import { formatDate } from "@/i18n/format";
import { loadRaised } from "@/lib/raised";
import { loadShots } from "@/lib/shots";
import s from "./Overview.module.css";

import { OverviewChats } from "./OverviewChats";
import { companyTeamsOnAction } from "@/server/actions/settings/notifications";
import { messageDeliveryAction, retryMessageAction } from "@/server/actions/message-delivery";
import type { Delivery } from "@/features/notify/delivery";
import { OverviewIdea, type IdeaMode, type OverviewIdeaProps } from "./OverviewIdea";
import { OverviewPhone } from "./OverviewPhone";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { avatarTone } from "@/lib/avatar";
import { DeptChip, PersonFace } from "@/components/ui/elements";
import { useIdInUrl, useUrlId } from "@/lib/use-url-id";
import { CustomPageView } from "@/components/projects/CustomPageView";
import { IdeaFilesView } from "@/components/projects/files/IdeaFilesView";
import { CaseDetailView } from "@/components/dashboard/shared/CaseDetailView";
import { CasePlanPanel } from "@/components/agent/CasePlanPanel";
import { ideaPagesId, useProjectPages } from "@/components/projects/projectPagesPreview";
import { mayEditIdeaPages, mayReviseIdea } from "@/features/projects/sidebar";
import { isOpenDraft, onDraft, visibleProjectsFor } from "@/features/projects/views";
import { idViewerOf } from "@/components/projects/parts";
import { applyIdeaEdits, applyPageEdits, ideaContent } from "@/features/ideas/edits";
import { useIdeaEdits } from "./ideaEditsPreview";
import { useOpenItem } from "@/components/inbox/useOpenItem";
import { IdeaMove } from "@/components/cases/IdeaMove";
import { IdeaSide } from "@/components/cases/IdeaSide";
import { RaiserStatus } from "@/components/cases/RaiserStatus";
import { raiserBox } from "@/features/cases/raiser-box";
import { IdeaSteps } from "@/components/cases/IdeaSteps";
import { questionOpen, reviseThenAnswer } from "@/features/cases/case-actions";
import { hasSetupIntent } from "@/lib/setup-intent";

// A count beside a menu label: nothing at 0 (lib/utils/quiet.ts).
const quietCount = (n: number) => (n > 0 ? <span className={s.count}>{n}</span> : null);

const EASE = "cubic-bezier(.2,.8,.2,1)";
// A phone gets its own case layout (OverviewPhone), like the inbox's IdeaDetailPhone.
const PHONE = "(max-width: 760px)";
const onPhoneChange = (fn: () => void) => { const m = window.matchMedia(PHONE); m.addEventListener("change", fn); return () => m.removeEventListener("change", fn); };
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);

type Filter = "all" | "move" | "problem" | "idea" | "mine";
type Sort = "move" | "wait";
const FILTER_LABEL: Record<Filter, MessageKey> = { all: "team.dashFilterAll", move: "team.dashFilterMove", problem: "team.dashFilterProblem", idea: "team.dashFilterIdea", mine: "team.dashFilterMine" };
const SORT_LABEL: Record<Sort, MessageKey> = { move: "team.dashSortMove", wait: "team.dashSortWait" };
const STATUS_LABEL: Record<OverviewStatus, MessageKey> = {
  move: "team.dashStatusMove", asked: "team.dashStatusAsked", replied: "team.dashStatusReplied", waiting: "team.dashStatusWaiting", approved: "team.dashStatusApproved", declined: "team.dashStatusDeclined", building: "team.dashStatusBuilding", shipped: "team.dashStatusShipped",
};
const stepLabel = (t: T, step: number) => (step >= OVERVIEW_STEP_COUNT ? t("team.dashStatusShipped") : overviewStepLabels()[step]);
// A case in a discussion is still waiting on its desk; the status says it is being talked over.
const statusLabel = (t: T, r: DashRow, st: OverviewStatus) => (r.talk && (st === "waiting" || st === "replied") ? t("team.dashInDiscussion") : t(STATUS_LABEL[st]));
// Still running: open, or waiting on an answer to a question (the clock is paused, nothing is answered yet).
const running = (r: DashRow) => r.open || r.paused;
const PAGE_SIZE = 50;

// A person's card, pinned under whatever was pressed and kept inside the window: their name and the
// seats they hold, and a link to their page when the viewer may open it (D15: no counts, no contact
// data; a handle has no page, so no link).
type Profile = { userId: string; name: string; x: number; y: number };
// On a phone it rises from the bottom as a sheet instead, like the inbox's person cards.
function ProfilePop({ profile, onClose, sheet }: { profile: Profile; onClose: () => void; sheet: boolean }) {
  const { href, tenant, seed } = useDemo();
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onClose, true);
    return () => { window.removeEventListener("keydown", onKey, true); window.removeEventListener("scroll", onClose, true); };
  }, [onClose]);
  const { name, userId } = profile;
  const seats = seed.seats.filter((x) => x.userId === userId).map((x) => seed.roles?.find((r) => r.id === x.roleId)?.title ?? "").filter(Boolean);
  const link = personHref(tenant, userId);
  return (
    <>
      <div className={s.closeProfile} data-sheet={sheet ? "true" : undefined} onClick={onClose} aria-hidden="true" />
      <div className={s.div113} data-sheet={sheet ? "true" : undefined} style={sheet ? undefined : { left: profile.x, top: profile.y }} role="dialog" aria-label={name}>
        <div className={s.div114}>
          <div className={s.div77}>
            <span className={s.initials5} data-avatar={avatarTone(name)}>{initialsOf(name)}</span>
            <span className={s.span2}><span className={s.desk}>{name}</span></span>
          </div>
          <div className={s.div115}>
            <span className={s.department}>{t("overview.personSeats")}</span>
            <span className={s.dept2}>{seats.length ? seats.join(", ") : t("overview.personNoSeat")}</span>
          </div>
          {link && <Link className={s.viewProfile} href={href(link)} onClick={onClose}>
            {t("team.dashViewProfile")}<svg width="8" height="12" viewBox="0 0 8 12" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 1l5 5-5 5" /></svg>
          </Link>}
        </div>
      </div>
    </>
  );
}

/**
 * `inPage`: the idea drawn as one page of its project (tools/IdeaTool): the idea alone, at its own height, with no
 * close button, no chats column and no small-screen sheet - the project page around it brings the way back.
 */
/**
 * The band on top of an idea that is closed without a project (DESIGN_RULES §9, one status, one carrier): withdrawn or declined. An open idea
 * needs no band (its steps and "Your move" say where it stands), and one said yes to links to its project from "Your move".
 */
function IdeaClosed({ c }: { c: ReducedCase }) {
  const t = useT();
  const declined = c.decided !== null && !(c.decided.answer === "yes" && c.decided.projectId);
  if (!c.withdrawn && !declined) return null;
  return (
    <div className={s.kind} data-kind={c.kind === "problem" ? "problem" : "idea"} data-state={c.withdrawn ? "withdrawn" : "declined"}>
      <span className={s.kindText}>{t(c.withdrawn ? "team.ideaKindWithdrawn" : "team.ideaKindDeclined")}</span>
    </div>
  );
}

export function DashboardView({ caseId, linkCases = false, embedded = false, title, inPage = false, raiserInactive = false }: { caseId?: string; linkCases?: boolean; embedded?: boolean; title?: React.ReactNode; inPage?: boolean; raiserInactive?: boolean } = {}) {
  const t = useT();
  const ctx = useDemo();
  const { seed, D, log, role, ready, href, tenant, act, me, f, motion, flag } = ctx;
  const isMe = (userId: string | null | undefined) => me.userId !== null && userId === me.userId;
  const router = useRouter();
  const [status, setStatus] = useState<ListStatus>("open");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("move");
  const [menu, setMenu] = useState<"status" | "filter" | "sort" | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  // Teams connected for the company: the message platform button may offer it (Paper "Messages · interactions" 3). Asked once per company.
  const [teamsOn, setTeamsOn] = useState(false);
  // How far my messages sent by Teams or mail got (Paper "Messages · interactions" 6): asked for the open idea, again while one is still sending.
  const [delivery, setDelivery] = useState<{ key: string; of: Record<string, Delivery> }>({ key: "", of: {} });
  const [deliveryTick, setDeliveryTick] = useState(0);
  // My messages that also went by Teams or mail, newest 50: their ids, as one key.
  const sentKey = me.userId === null ? "" : log.events
    .filter((e) => (e.type === "case.commented" || e.type === "case.answered") && e.actorUserId === me.userId && (e.payload.sendVia === "teams" || e.payload.sendVia === "mail"))
    .slice(-50).map((e) => e.id).join(",");
  useEffect(() => {
    if (!sentKey) return;
    let live = true;
    messageDeliveryAction(tenant.slug, sentKey.split(",")).then((of) => { if (live) setDelivery({ key: sentKey, of }); }, () => undefined);
    return () => { live = false; };
  }, [sentKey, tenant.slug, deliveryTick]);
  useEffect(() => {
    if (!Object.values(delivery.of).some((d) => d.state === "sending")) return;
    const id = setTimeout(() => setDeliveryTick((n) => n + 1), 15_000);
    return () => clearTimeout(id);
  }, [delivery]);
  useEffect(() => {
    let live = true;
    companyTeamsOnAction(tenant.slug).then((on) => { if (live) setTeamsOn(on); }, () => undefined);
    return () => { live = false; };
  }, [tenant.slug]);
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
  }, [menu, sel, closeCase, inPage]);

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
  if (!ready) return <PageSkeleton kind="dashboard" />;

  const P = seed.promiseDays;
  const briefCtx = { people: seed.people, depts: seed.depts, ideas: seed.ideas, t };
  // With projects on, the table shows what is still moving; what was decided is one pick away in the
  // status menu: became a project, or declined.
  const split = flag("projects");
  const everyRow = D.cases.filter((c) => visibleTo(ctx, c)).map((c) => dashboardRow(c, P, me, log));
  const rows = split ? everyRow.filter((r) => inStatus(r.archive, status) || r.id === sel) : everyRow;
  const statusLabelOf = (k: ListStatus) => (k === "open" ? t("dashboard.archiveOpen") : archiveLabel(k, ctx.locale));
  const statusCount = (k: ListStatus) => everyRow.filter((r) => inStatus(r.archive, k)).length;
  const filters: Filter[] = role === "member" ? ["all", "move", "problem", "idea"] : ["all", "move", "problem", "idea", "mine"]; // every row is the employee's own
  // Your move: a question for you, or someone's case on your desk, waiting for your answer.
  const onMyDesk = (r: DashRow) => { const x = D.cases.find((k) => k.id === r.id); return !!x && onDeskOf(x, me); };
  const yourMove = (r: DashRow) => r.status === "move"
    || (!r.mine && r.open && (r.status === "waiting" || r.status === "replied") && onMyDesk(r));
  const shownStatus = (r: DashRow): OverviewStatus => (yourMove(r) ? "move" : r.status);
  const test: Record<Filter, (r: DashRow) => boolean> = {
    all: () => true, move: yourMove, problem: (r) => r.kind === "problem", idea: (r) => r.kind === "idea", mine: (r) => r.mine,
  };
  const shown = rows.filter(test[filter]).sort((a, b) => {
    if (running(a) !== running(b)) return running(a) ? -1 : 1;
    if (sort === "move" && yourMove(a) !== yourMove(b)) return yourMove(a) ? -1 : 1;
    return b.openDays - a.openDays;
  });
  const pageKey = [filter, sort, status].join("|");
  const lastPage = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const page = Math.min(pg.key === pageKey ? pg.n : 1, lastPage);
  const pageRows = pageOf(shown, page, PAGE_SIZE);
  const from = shown.length ? (page - 1) * PAGE_SIZE + 1 : 0, to = from + pageRows.length - (shown.length ? 1 : 0);
  const goPage = (n: number) => setPg({ key: pageKey, n });
  const roleTitles = seed.roles ?? [];
  const deskOf = (cs: ReducedCase): DeskLabel => deskLabel(cs, seed.seats, roleTitles);
  const deskNameOf = (d: DeskLabel) => d.role ?? t("overview.deskNone");
  const deskSubOf = (d: DeskLabel) => d.names.join(", ") + (d.more > 0 ? " " + t("overview.deskMore", { count: d.more }) : "") + (d.role !== null && d.names.length === 0 ? t("overview.deskVacant") : "");
  const caseOf = (id: string) => D.cases.find((k) => k.id === id) ?? null;

  // A card for someone with a user id (never looked up by name); a case without one has no card.
  const profileOf = (userId: string | null, name: string) => (userId === null ? null : (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault(); e.stopPropagation();
    const u = window.innerWidth > 760 && window.innerWidth < 1600 ? 0.75 : 1, w = 280 * u;
    const b = e.currentTarget.getBoundingClientRect();
    setProfile({ userId, name, x: Math.max(8, Math.min(b.left, window.innerWidth - w - 8)), y: Math.max(8, Math.min(b.bottom + 8, window.innerHeight - 200 * u)) });
  });
  const pick = (id: string) => { openCase(id); setMode("idea"); setMenu(null); };
  const pop = profile && <ProfilePop profile={profile} sheet={phone} onClose={() => setProfile(null)} />;
  let phoneCase: React.ReactNode = null; // on a phone the open case is a layer over the table

  // The open case - only one this viewer may see - with everything its two halves show, as props.
  const row = sel ? rows.find((r) => r.id === sel) ?? null : null;
  const c = row ? D.cases.find((x) => x.id === row.id) ?? null : null;
  if (row && c) {
    const desk = deskOf(c);
    const raised = raisedWith(c);
    const added = rescoresOn(log, c.id);
    // The written brief when there is one: the static demo's, or what the raise page saved when it was published here.
    const brief = applyIdeaEdits(briefForCase(c, { ...briefCtx, briefs: { ...seed.briefs, ...loadRaised(tenant.slug) } }, {
      promiseDays: P, viewer: me, affected: row.affected, attachments: raised.attachments, updates: added.length,
      passTo: "", history: "", side: onDeskOf(c, me) && !row.mine ? "desk" : "raiser",
    }), ideaEdits);
    const late = row.open && row.overdue;
    // The first chat is with whoever holds it (the role, then its holders) - or, for the holder, with whoever raised it.
    const talk = onDeskOf(c, me) && !row.mine ? { name: c.from, sub: c.fromDept } : { name: deskNameOf(desk), sub: deskSubOf(desk) };
    const roleTitleOf = (userId: string | null) => {
      const seat = userId === null ? undefined : seed.seats.find((x) => x.userId === userId);
      return (seat && roleTitles.find((r) => r.id === seat.roleId)?.title) || "";
    };
    const canAnswer = row.mine && c.status === "asked";
    // A new text while the desk's question is open also answers it, so it goes back to the desk (SEE D20, as in VersionsPanel).
    // A title alone answers nothing: the question stays open and the raiser can still answer it.
    const revise = async (body: string | undefined, title?: string) => {
      const version = c.versions.length + 1;
      const answers = body !== undefined && questionOpen(c);
      const ok = await reviseThenAnswer({ revise: () => act.revise(c.id, body ?? c.body, title), answer: (text) => act.answer(c.id, text) }, version, answers);
      if (ok) ctx.showToast(answers ? t("team.ideaEditAnswered", { version, name: c.question?.by ?? "" }) : t("team.ideaEditSaved", { version }));
    };
    const ideaProps: OverviewIdeaProps = {
      // A problem says so where the idea says who raised it (DESIGN_RULES §2: told apart by a label); the band of old is gone.
      id: c.id, title: c.title, raised: f(c.raisedDay), dept: (c.kind === "problem" ? t("team.ideaKindProblem") + " · " : "") + (row.mine ? "" : c.from + " · ") + c.fromDept,
      steps: overviewSteps(c, f, row.mine, ctx.locale, ctx.S.projects.find((x) => x.id === c.decided?.projectId)?.startedDay ?? null), desk, deskBelow: !inPage && onDeskOf(c, me) && !row.mine,
      // One card from the title to what happens next (Paper "KEEP · Inbox idea · steps open"): the steps before the yes sit under the stage line.
      below: inPage ? undefined : <IdeaSteps key={"steps-" + c.id} c={c} inHead />,
      // What came back to the raiser, with its moves (Paper "KEEP · Progress · sent back / not taken on / now a project").
      status: row.mine && !inPage && raiserBox(c) ? <RaiserStatus c={c} box={raiserBox(c)!} /> : undefined,
      wait: {
        text: !running(row) ? t("team.dashWaitAnswered", { n: row.clock }) : late ? t("team.dashWaitLate", { n: row.clock, days: P }) : t(row.paused ? "team.dashWaitOpenPaused" : "team.dashWaitOpen", { n: row.clock, days: P }),
        pct: Math.min(100, (row.clock / P) * 100), tone: !running(row) ? "done" : late ? "late" : "open",
      },
      brief,
      // What the raise page attached (the idea document, PDFs, sheets), then the screenshots kept in this browser.
      files: [...brief.files.map((x) => ({ name: x.name, ext: x.ext || "FILE", meta: x.size || t("team.dashFile") })), ...loadShots(tenant.slug, c.id).map((x) => ({ name: x.name, ext: extOf(x.name) || "IMG", meta: t("team.dashScreenshot") }))],
      added: added.map((m) => ({ text: m.text, when: f(m.day) + (isMe(m.byUserId) ? "" : " · " + m.by) })),
      versions: c.versions.length > 1 ? c.versions.map((v) => ({ n: v.version, when: f(v.day), title: v.title })) : [],
      mode, onMode: setMode, onClose: inPage ? undefined : closeCase, inProject: inPage,
      // The raiser edits it while open, the project lead after its yes (features/cases/permissions.ts, case.revised): the
      // title and text go out as the next version; Affects and Context stay in this browser for now.
      edit: mayReviseIdea(c, me.userId, ctx.S.projects) ? {
        onSave: (ch) => {
          if (ch.affects || ch.context !== undefined || ch.prompts) addIdeaEdits({ ...(ch.affects ? { affects: ch.affects } : {}), ...(ch.context !== undefined ? { context: ch.context } : {}), ...(ch.prompts ? { prompts: ch.prompts } : {}) });
          if (ch.title !== undefined || ch.body !== undefined) {
            revise(ch.body, ch.title);
          }
        },
      } : null,
    };
    // In the projects frame the idea's parts follow the raise card and are edited its way (Paper "Idea · editing"):
    // the author's lines stay in Context, the system's move to Who, which is read only.
    if (flag("projects")) {
      const sys = { worth: t("brief.worth"), routedAs: t("brief.flaggedAs"), drop: [t("brief.ownerOnMap"), t("brief.openFor"), t("brief.history")] };
      const relabel = (label: string) => (label === sys.worth ? t("team.ideaWorth") : label === sys.routedAs ? t("team.ideaRoutedAs") : label);
      ideaProps.page = {
        content: applyPageEdits(ideaContent(brief, c.title, ideaProps.files, sys), ideaEdits),
        who: {
          raisedBy: brief.author.name + (!brief.author.anonymous && brief.author.role && brief.author.role !== brief.author.dept ? " · " + brief.author.role : ""),
          team: brief.author.dept || null,
          routing: brief.routing.map((r) => ({ name: r.name, role: r.role ?? "", why: r.why ?? "" })),
          lines: brief.prompts.filter((x) => [sys.worth, sys.routedAs, ...sys.drop].includes(x.label)).map((x) => ({ label: relabel(x.label), text: x.text })),
        },
        depts: seed.depts.map((d) => d.name), nextVersion: c.versions.length + 1,
        onSave: ideaProps.edit ? (ch) => {
          const { title, description, ...rest } = ch;
          if (Object.keys(rest).length) addIdeaEdits(rest);
          if (title !== undefined || description !== undefined) {
            revise(description, title);
          }
        } : null,
      };
    }
    // The idea's other conversations (Kevin, 1 Dec 2026): a step's chat is named by what the step asks; anyone on the org chart may be talked to.
    const nameOfUser = (userId: string) => seed.seats.find((x) => x.userId === userId)?.label ?? null;
    const stepSub = (st: CaseStep) => st.kind === "approval" ? (st.amountEur !== null ? t("team.chatsStepFunding", { amount: formatEuro(ctx.locale, st.amountEur) }) : t("team.chatsStepApproval"))
      : st.kind === "check" ? t("team.chatsStepCheck", { title: st.title }) : st.kind === "trial" ? t("team.chatsStepTrial", { title: st.title }) : t("team.chatsStepAsk");
    const talkable = [...new Map(seed.seats.filter((x) => x.userId && x.userId !== me.userId).map((x) => [x.userId as string, { userId: x.userId as string, name: x.label }])).values()];
    const chats = (
          <OverviewChats key={c.id} me={me} talk={talk} status={row.status} yourMove={yourMove(row)} entries={deskThread(c, log, seed.seats)} f={f}
            canAnswer={canAnswer} onSend={(text, via) => (canAnswer ? act.answer(c.id, text, via) : act.comment(c.id, text, via))} teamsOn={teamsOn}
            delivery={delivery.key === sentKey ? { of: delivery.of, onRetry: (id) => { retryMessageAction(tenant.slug, id).then(() => setDeliveryTick((n) => n + 1), () => undefined); } } : undefined}
            supporters={brief.feed.supporters} sentiment={brief.feed.sentiment}
            feed={commentsOn(log, c.id).filter((m) => !m.rescore).map((m) => ({ name: isMe(m.byUserId) ? t("team.dashYou") : m.by, userId: m.byUserId ?? null, role: isMe(m.byUserId) ? t("team.dashYou") : roleTitleOf(m.byUserId ?? null) || t("team.dashComment"), text: m.text, when: f(m.day), mine: isMe(m.byUserId) }))}
            onComment={(text) => act.comment(c.id, text)}
            profileOf={profileOf}
            more={conversationsOf(c, log, me.userId, nameOfUser).map((cv) => ({
              id: cv.id, name: cv.name, lines: cv.lines,
              sub: roleTitleOf(cv.userId) || (cv.kind === "with" ? t("team.chatsWith") : stepSub(cv.step)),
              ...(cv.kind === "step" ? {
                aside: stepSub(cv.step),
                opening: {
                  line: t("team.chatsStepStarted", { by: cv.step.by }), day: cv.step.day,
                  card: { kicker: t("team.chatsIdeaVersion", { v: c.versions.length }), title: c.title, text: c.body, by: [c.from, c.fromDept].filter(Boolean).join(" · "), href: ideaPath + "?id=" + encodeURIComponent(c.id) },
                },
              } : {
                // A conversation someone started about the idea: the idea went along as its first message (Paper "Messages · interactions" 8).
                aside: t("team.chatsWith"),
                opening: {
                  line: cv.lines[0]?.byUserId === me.userId ? t("team.chatsYouStarted") : t("team.chatsStartedBy", { by: cv.lines[0]?.by ?? cv.name }), day: cv.lines[0]?.day ?? 0,
                  card: { kicker: t("team.chatsIdeaVersion", { v: c.versions.length }), title: c.title, text: c.body, by: [c.from, c.fromDept].filter(Boolean).join(" · "), href: ideaPath + "?id=" + encodeURIComponent(c.id) },
                },
              }),
              onSend: (text: string, via?: "teams" | "mail") => (cv.kind === "step" ? act.stepComment(c.id, cv.step.id, text, via) : act.talk(c.id, cv.userId, text, via)),
            }))}
            start={me.userId !== null && !inPage ? { people: talkable, onStart: (userId, text) => act.talk(c.id, userId, text) } : undefined}
            seen={me.userId !== null ? { upTo: chatsSeen(log, c.id, me.userId), onSeen: (chat, upTo) => act.chatSeen(c.id, chat, upTo) } : undefined} />
    );
    if (phone && !inPage) {
      const ids = shown.map((r) => r.id), at = ids.indexOf(c.id);
      phoneCase = (
        <OverviewPhone key={c.id} idea={ideaProps} chats={chats} yourMove={yourMove(row)} move={<IdeaMove c={c} desk={deskItem} />}
          after={<CaseDetailView key={"case-" + c.id} caseId={c.id} raiserInactive={raiserInactive} embedded />}
          nav={{ index: at, count: ids.length, onPrev: () => at > 0 && openCase(ids[at - 1]), onNext: () => at < ids.length - 1 && openCase(ids[at + 1]) }} />
      );
    } else {
      const addedPage = pageParam ? ideaPages.pages.find((x) => x.id === pageParam) : undefined;
      const view = addedPage ? "added" : pageParam === "files" || pageParam === "chats" ? pageParam : "idea";
      const editsPages = mayEditIdeaPages({ userId: me.userId });
      return (
        <div className={s.root} data-open="true" data-view={view} data-in-page={inPage || undefined}>
          <div className={s.div20}>
            {view !== "chats" && (
              <div className={s.div21} ref={paneRef}>
                {/* An idea never looks like a project (Kevin, 16 Nov 2026): it says what it is and that it is not a project yet. */}
                {view === "idea" && (inPage ? <p className={s.kindOrigin}>{t("team.ideaKindOrigin")}</p> : <IdeaClosed c={c} />)}
                {/* "Your move" beside the idea (DESIGN_RULES §9): the one place for every move on it, the desk's decision as the inbox has it,
                    an approver's vote, the raiser's answer or resend. A project's own Idea page (inPage) is its origin and stays read only. */}
                {view === "idea" && (inPage ? <OverviewIdea key={c.id} {...ideaProps} /> : (
                  <div className={s.ideaGrid}>
                    <div className={s.ideaMain}>
                      <OverviewIdea key={c.id} {...ideaProps} />
                      {/* The idea's one page (Kevin, 16 Nov 2026): under the card, what only the case view had - the approval line,
                          routing, cost and the history. */}
                      <CaseDetailView key={"case-" + c.id} caseId={c.id} raiserInactive={raiserInactive} embedded />
                      <CasePlanPanel caseId={c.id} />
                    </div>
                    <aside className={s.ideaSide}><IdeaMove key={"move-" + c.id} c={c} desk={deskItem} /></aside>
                    {/* From the feed and History (Paper "Progress · idea · Progress page"): under the moves, after the idea on a narrow screen. */}
                    <div className={s.ideaMore}><IdeaSide key={"side-" + c.id} c={c} /></div>
                  </div>
                ))}
                {/* The idea's own SharePoint folder, read as the viewer (Kevin, 1 Dec 2026); without one, or in the demo, what was raised with it. */}
                {view === "files" && (ctx.serverMode && c.folder ? <IdeaFolderView caseId={c.id} folder={c.folder} /> : <IdeaFilesView items={ideaProps.files} folder={c.folder} />)}
                {view === "added" && addedPage && <CustomPageView storeId={ideaPagesId(c.id)} page={addedPage} editor={editsPages} />}
              </div>
            )}
            {/* In the projects frame Chats is a page of its own that people add; elsewhere it stays beside the idea. */}
            {!inPage && (view === "chats" || !flag("projects")) && chats}
          </div>
          {pop}
        </div>
      );
    }
  }

  return (
    <div className={s.root} data-embedded={embedded ? "true" : undefined}>
      <div className={s.div7}>
        <div className={s.div8}>
          <div className={s.div9}>
            {/* On the Projects page the column brings its own heading. */}
            {embedded ? title : <h1 className={s.overview}>{t("team.dashOverview")}</h1>}
          </div>
          <div className={s.div10}>
            {menu && <div className={s.closeMenu} onClick={() => setMenu(null)} aria-hidden="true" />}
            {/* One status menu, where Open | Archive and the archive's outcome chips used to be two rows of controls. */}
            {split && (
              <div className={s.div11}>
                <button type="button" className={s.toggleFilter} onClick={() => setMenu(menu === "status" ? null : "status")} aria-expanded={menu === "status"} aria-haspopup="menu">
                  {statusLabelOf(status)}{quietCount(statusCount(status))}
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                </button>
                {menu === "status" && (
                  <div className={s.div12} data-first="true" role="menu" aria-label={t("dashboard.archiveOpenOrArchived")}>
                    {LIST_STATUSES.map((k) => (
                      <button key={k} type="button" role="menuitemradio" aria-checked={status === k} className={s.pick} data-on={status === k ? "true" : undefined} onClick={() => { setStatus(k); setMenu(null); }}>
                        <span className={s.label}>{statusLabelOf(k)}</span>
                        {quietCount(statusCount(k))}
                        <span className={s.check}>{status === k ? "✓" : ""}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className={s.div11}>
              <button type="button" className={s.toggleFilter} onClick={() => setMenu(menu === "filter" ? null : "filter")} aria-expanded={menu === "filter"} aria-haspopup="menu">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
                {filter === "all" ? t("team.dashFilter") : t(FILTER_LABEL[filter])}
              </button>
              {menu === "filter" && (
                <div className={s.div12} role="menu">
                  {filters.map((k) => (
                    <button key={k} type="button" role="menuitemradio" aria-checked={filter === k} className={s.pick} data-on={filter === k ? "true" : undefined} onClick={() => { setFilter(k); setMenu(null); }}>
                      <span className={s.label}>{t(FILTER_LABEL[k])}</span>
                      {quietCount(rows.filter(test[k]).length)}
                      <span className={s.check}>{filter === k ? "✓" : ""}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className={s.div11}>
              <button type="button" className={s.toggleSort} onClick={() => setMenu(menu === "sort" ? null : "sort")} aria-expanded={menu === "sort"} aria-haspopup="menu">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" /></svg>
                {sort === "move" ? t("team.dashSort") : t(SORT_LABEL[sort])}
              </button>
              {menu === "sort" && (
                <div className={s.div12} role="menu">
                  {(["move", "wait"] as const).map((k) => (
                    <button key={k} type="button" role="menuitemradio" aria-checked={sort === k} className={s.pick} data-on={sort === k ? "true" : undefined} onClick={() => { setSort(k); setMenu(null); }}>
                      <span className={s.label}>{t(SORT_LABEL[k])}</span>
                      <span className={s.check}>{sort === k ? "✓" : ""}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className={s.div13} role="table" aria-label={t("team.dashTable")}>
          <div className={s.div14} role="row">
            <span role="columnheader">{t("team.dashColWhat")}</span><span role="columnheader">{t("team.dashColOpenSince")}</span><span role="columnheader">{t("team.dashColStage")}</span><span role="columnheader">{t("team.dashColDesk")}</span>
            <span role="columnheader" className={s.status}>{t("team.dashColStatus")}</span>
          </div>
          {pageRows.map((r, i) => {
            const cs = caseOf(r.id);
            const desk = cs ? deskOf(cs) : { role: null, names: [], more: 0, escalation: null };
            const deskName = deskNameOf(desk), deskSub = deskSubOf(desk);
            const os = cs ? openSince(cs, log.day, seed.clock) : { date: null, days: r.openDays, pastPromise: 0 };
            const late = r.open && r.overdue;
            const st = shownStatus(r);
            const badgeTone = st === "move" ? "move" : st === "replied" ? "replied" : undefined;
            const days = running(r) ? r.openDays : r.clock;
            // Past the promise, the cell says only how far past it is: the days open would repeat the same clock.
            const whenMain = late ? (os.date ? t("overview.pastPromise", { count: os.pastPromise }) : t("team.dashPastPromise"))
              : os.date ? t("overview.workdays", { count: days }) : t("team.dashDaysShort", { n: days });
            const whenSub = !running(r) ? t("team.dashAnswered")
              : late ? null
              : r.paused ? t("team.dashClockPaused")
              : os.date ? t("overview.sinceDate", { date: formatDate(ctx.locale, new Date(os.date + "T12:00:00Z"), "dayMonth") })
              : t("team.dashDaysLeft", { n: P - r.clock });
            // A phone gets the inbox's list row: the desk's role as the avatar, the title and two quiet lines,
            // days open and the status on the right. The steps and roles live in the opened case.
            if (phone) return (
              <div key={r.id} className={s.mRow} role="row" tabIndex={0} onClick={() => pick(r.id)} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) pick(r.id); }}>
                <span className={s.mAvatar} data-avatar={avatarTone(deskName)} aria-hidden="true">{initialsOf(deskName)}</span>
                <span className={s.mBody}>
                  <span className={s.mMain} role="cell">
                    <span className={s.mTitle}>{r.title}</span>
                    <span className={s.mWho}>{deskName}<span className={s.mMute}> · {stepLabel(t, r.step)}</span></span>
                    <span className={s.mSub}>{r.mine ? null : r.from + " · "}{r.fromDept ? <DeptChip name={r.fromDept} /> : null}</span>
                  </span>
                  <span className={s.mRight} role="cell">
                    <span className={s.mWhen} data-tone={late ? "late" : undefined}>{!running(r) ? t("team.dashAnswered") : late ? t("team.dashPastPromise") : t("team.dashDaysOpen", { n: r.openDays })}</span>
                    <span className={s.badge} data-tone={badgeTone}>{statusLabel(t, r, st)}</span>
                  </span>
                </span>
              </div>
            );
            return (
              <div key={r.id} className={s.pick2} role="row" tabIndex={0} onClick={() => pick(r.id)} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) pick(r.id); }} style={{ animationDelay: Math.min(i, 12) * 55 + "ms" }}>
                <div className={s.div15} role="cell">
                  <span className={s.title}>{r.title}</span>
                  <div className={s.div16}><span className={s.dept}>{r.mine ? null : r.from + " · "}{r.fromDept ? <DeptChip name={r.fromDept} /> : null}</span></div>
                </div>
                <div className={s.div17} role="cell" data-tone={late ? "late" : !running(r) ? "done" : undefined}>
                  <span className={s.wait}>{whenMain}</span>
                  {whenSub && <span className={s.waitSub}>{whenSub}</span>}
                </div>
                <div className={s.div18} role="cell">
                  <span className={s.stage}>{stepLabel(t, r.step)}</span>
                  <div className={s.div19}>{overviewStepLabels().map((x, k) => <span key={x} className={s.span} data-tone={k < r.step ? "done" : k === r.step ? "now" : undefined} />)}</div>
                </div>
                <div className={s.onProfile} role="cell">
                  <PersonFace name={deskName} size="sm" />
                  <span className={s.span2}>
                    <span className={s.desk}>{deskName}</span>
                    {deskSub && <span className={s.role}>{deskSub}</span>}
                    {desk.escalation && <span className={s.deskEsc}>{t("overview.deskMoved", { role: desk.escalation })}</span>}
                  </span>
                </div>
                <div className={s.div5} role="cell"><span className={s.badge} data-tone={badgeTone}>{statusLabel(t, r, st)}</span></div>
              </div>
            );
          })}
          {rows.length === 0 && (
            <div className={s.nothingHere}>{role === "member" ? t("team.dashEmptyMember") : t("team.dashEmptyOther")} <Link href={href("/raise")}>{t("team.dashRaiseFirst")}</Link></div>
          )}
          {rows.length > 0 && shown.length === 0 && <div className={s.nothingHere}>{t("team.dashNothingHere")}</div>}
        </div>
        {shown.length > PAGE_SIZE && (
          <div className={s.pager} role="navigation">
            <span className={s.pagerInfo}>{t("overview.pageRange", { from, to, n: shown.length })}</span>
            <button type="button" className={s.pagerBtn} disabled={page <= 1} onClick={() => goPage(page - 1)} aria-label={t("overview.pagePrev")}>‹</button>
            <button type="button" className={s.pagerBtn} disabled={page >= lastPage} onClick={() => goPage(page + 1)} aria-label={t("overview.pageNext")}>›</button>
          </div>
        )}
      </div>
      <div className={s.layer} data-open={phoneCase ? "true" : undefined} data-layer={phoneCase ? "true" : undefined} aria-hidden={!phoneCase || undefined}>{phoneCase}</div>
      {pop}
    </div>
  );
}
