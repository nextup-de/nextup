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
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAct, useLook, useShell, useWorkspace } from "@/components/workspace/contexts";
import { useT } from "@/i18n/client";
import type { ListStatus } from "@/features/cases/discussion";
import { faceInitials } from "@/lib/utils/format";
import { onDeskOf } from "@/features/cases/selectors";
import { deskLabel } from "@/features/overview/rows";
import { personHref } from "@/features/people/links";
import s from "./Overview.module.css";

import { OverviewPhone } from "./OverviewPhone";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { avatarTone } from "@/lib/avatar";
import { CaseDetailView } from "@/components/dashboard/shared/CaseDetailView";
import { IdeaMove } from "@/components/cases/IdeaMove";
import { dashboardList, deskNameOf, deskSubOf, PAGE_SIZE, type Filter, type Menu, type Sort } from "./dashboardList";
import { useMessageDelivery } from "./useMessageDelivery";
import { useDashboardCase } from "./useDashboardCase";
import { caseIdeaProps } from "./caseIdeaProps";
import { CaseChats } from "./CaseChats";
import { OpenCase } from "./OpenCase";
import { DashboardMenus } from "./DashboardMenus";
import { DashboardRow } from "./DashboardRow";

// A person's card, pinned under whatever was pressed and kept inside the window: their name and the
// seats they hold, and a link to their page when the viewer may open it (no counts, no contact
// data; a handle has no page, so no link).
type Profile = { userId: string; name: string; x: number; y: number };
// On a phone it rises from the bottom as a sheet instead, like the inbox's person cards.
function ProfilePop({ profile, onClose, sheet }: { profile: Profile; onClose: () => void; sheet: boolean }) {
  const { href, tenant, seed } = useWorkspace();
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
            <span className={s.initials5} data-avatar={avatarTone(name)}>{faceInitials(name)}</span>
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
export function DashboardView({ caseId, linkCases = false, embedded = false, title, inPage = false, raiserInactive = false }: { caseId?: string; linkCases?: boolean; embedded?: boolean; title?: React.ReactNode; inPage?: boolean; raiserInactive?: boolean } = {}) {
  const t = useT();
  const look = useLook();
  const { seed, D, role, ready, href, me } = look;
  const act = useAct();
  const { showToast } = useShell();
  const [status, setStatus] = useState<ListStatus>("open");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("move");
  const [menu, setMenu] = useState<Menu>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const messages = useMessageDelivery();
  const open = useDashboardCase({ caseId, linkCases, inPage, menu, setMenu });
  const { sel, phone, openCase, closeCase, pg, setPg } = open;
  if (!ready) return <PageSkeleton kind="dashboard" />;

  const list = dashboardList(look, { status, filter, sort, sel, pg });
  const { rows, shown, yourMove, pageKey, lastPage, page, pageRows, from, to } = list;
  const goPage = (n: number) => setPg({ key: pageKey, n });

  // A card for someone with a user id (never looked up by name); a case without one has no card.
  const profileOf = (userId: string | null, name: string) => (userId === null ? null : (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault(); e.stopPropagation();
    const u = window.innerWidth > 760 && window.innerWidth < 1600 ? 0.75 : 1, w = 280 * u;
    const b = e.currentTarget.getBoundingClientRect();
    setProfile({ userId, name, x: Math.max(8, Math.min(b.left, window.innerWidth - w - 8)), y: Math.max(8, Math.min(b.bottom + 8, window.innerHeight - 200 * u)) });
  });
  const pick = (id: string) => { openCase(id); open.setMode("idea"); setMenu(null); };
  const pop = profile && <ProfilePop profile={profile} sheet={phone} onClose={() => setProfile(null)} />;
  let phoneCase: React.ReactNode = null; // on a phone the open case is a layer over the table

  // The open case - only one this viewer may see - with everything its two halves show, as props.
  const row = sel ? rows.find((r) => r.id === sel) ?? null : null;
  const c = row ? D.cases.find((x) => x.id === row.id) ?? null : null;
  if (row && c) {
    const desk = deskLabel(c, seed.seats, seed.roles ?? []);
    const { ideaProps, brief } = caseIdeaProps({ look, act, showToast, t, c, row, desk, inPage, mode: open.mode, setMode: open.setMode, closeCase, ideaEdits: open.ideaEdits, addIdeaEdits: open.addIdeaEdits });
    // The first chat is with whoever holds it (the role, then its holders) - or, for the holder, with whoever raised it.
    const talk = onDeskOf(c, me) && !row.mine ? { name: c.from, sub: c.fromDept } : { name: deskNameOf(t, desk), sub: deskSubOf(t, desk) };
    const chats = (
      <CaseChats key={c.id} c={c} row={row} yourMove={yourMove(row)} talk={talk} canAnswer={row.mine && c.status === "asked"} feed={brief.feed}
        messages={messages} profileOf={profileOf} ideaPath={open.ideaPath} inPage={inPage} />
    );
    if (phone && !inPage) {
      const ids = shown.map((r) => r.id), at = ids.indexOf(c.id);
      phoneCase = (
        <OverviewPhone key={c.id} idea={ideaProps} chats={chats} yourMove={yourMove(row)} move={<IdeaMove c={c} desk={open.deskItem} />}
          after={<CaseDetailView key={"case-" + c.id} caseId={c.id} raiserInactive={raiserInactive} embedded />}
          nav={{ index: at, count: ids.length, onPrev: () => at > 0 && openCase(ids[at - 1]), onNext: () => at < ids.length - 1 && openCase(ids[at + 1]) }} />
      );
    } else {
      return (
        <OpenCase c={c} ideaProps={ideaProps} chats={chats} pop={pop} pageParam={open.pageParam} ideaPages={open.ideaPages}
          inPage={inPage} raiserInactive={raiserInactive} deskItem={open.deskItem} paneRef={open.paneRef} />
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
          <DashboardMenus list={list} menu={menu} setMenu={setMenu} status={status} setStatus={setStatus} filter={filter} setFilter={setFilter} sort={sort} setSort={setSort} />
        </div>
        <div className={s.div13} role="table" aria-label={t("team.dashTable")}>
          <div className={s.div14} role="row">
            <span role="columnheader">{t("team.dashColWhat")}</span><span role="columnheader">{t("team.dashColOpenSince")}</span><span role="columnheader">{t("team.dashColStage")}</span><span role="columnheader">{t("team.dashColDesk")}</span>
            <span role="columnheader" className={s.status}>{t("team.dashColStatus")}</span>
          </div>
          {pageRows.map((r, i) => <DashboardRow key={r.id} r={r} i={i} st={list.shownStatus(r)} phone={phone} pick={pick} />)}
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
