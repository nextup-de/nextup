"use client";
// The simple shell's search. The magnifier opens the navigation pill into a search box; below it a
// card in the Overview's language: filter pills, then the cases this person may open (status badge
// and the five steps, as on the Overview) and people. With nothing typed it offers what waits on you,
// what you opened last and the places. ↑↓ move, ↵ opens, esc clears the text, then closes.
import Link from "next/link";
import { useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { simpleNavFor } from "@/config/nav";
import { useT } from "@/i18n/client";
import type { MessageKey, T } from "@/i18n";
import { OVERVIEW_STEP_COUNT, overviewStepLabels, type OverviewStatus } from "@/features/cases/rows";
import { highlight } from "@/features/search";
import type { NavHit } from "@/components/shell/navbarIndex";
import styles from "./SimpleShell.module.css";
import { avatarTone } from "@/lib/avatar";
import { faceInitials } from "@/lib/utils/format";
import { useNavSearch, type Filter } from "./useNavSearch";

const FILTERS: [Filter, MessageKey][] = [
  ["all", "shell.searchAll"], ["Problem", "shell.searchProblems"], ["Idea", "shell.searchIdeas"], ["Person", "shell.searchPeople"],
];
// The Overview's status words and badge tones (team/DashboardView), so a case reads the same in both places.
const STATUS_LABEL: Record<OverviewStatus, MessageKey> = {
  move: "shell.statusMove", asked: "shell.statusAsked", replied: "shell.statusReplied", waiting: "shell.statusWaiting",
  approved: "shell.statusApproved", declined: "shell.statusDeclined", building: "shell.statusBuilding", shipped: "shell.statusShipped",
};

const NAV_KEYS: Record<string, MessageKey> = {
  Dashboard: "shell.navDashboard", Inbox: "shell.navInbox", "My cases": "shell.navMyCases", Problems: "shell.navProblems",
  Ideas: "shell.navIdeas", Raise: "shell.navRaise", Explore: "shell.navExplore", Feed: "shell.navFeed", Decisions: "decisions.navLabel",
  Collaboration: "shell.navCollaboration", Projects: "shell.navProjects", Progress: "shell.navProgress", Settings: "shell.navSettings",
  Overview: "shell.navOverview",
};
/** A navigation label from src/config/nav.ts in the viewer's language; an unknown label stays as it is. */
export function navLabel(t: (key: MessageKey) => string, label: string): string {
  const key = NAV_KEYS[label];
  return key ? t(key) : label;
}

type NavCase = NonNullable<NavHit["case"]>;

// The parts of a match are plain functions, not components: every key typed renders all the matches again.

/** The mark of a case: a bulb for an idea, an exclamation in a circle for a problem. */
function kindMark(r: NavHit) {
  const line = { fill: "none", stroke: "currentColor", strokeLinecap: "round" as const };
  return (
    <span className={styles.sMark} data-kind={r.kind} aria-hidden="true">
      {r.kind === "Idea"
        ? <svg width="15" height="15" viewBox="0 0 24 24" strokeWidth="2" strokeLinejoin="round" {...line}>
            <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2V16h5v-.2c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z" />
          </svg>
        : <svg width="15" height="15" viewBox="0 0 24 24" strokeWidth="2.2" {...line}>
            <circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5v.01" />
          </svg>}
    </span>
  );
}

/** How long a case is open, or that it is answered. */
function caseAge(t: T, c: NavCase) {
  const open = c.late ? t("shell.searchPastPromise") : t("shell.searchDaysOpen", { days: c.days });
  return <span data-tone={c.late ? "late" : undefined}>{c.open ? open : t("shell.searchAnswered")}</span>;
}

/** A case's status badge and its five steps, with the desk it is on. */
function caseSide(t: T, c: NavCase) {
  const steps = overviewStepLabels();
  const loud = c.status === "move" || c.status === "replied";
  const where = c.step >= OVERVIEW_STEP_COUNT ? t("shell.statusShipped") : t("shell.searchOnDesk", { step: steps[c.step], desk: c.desk });
  const toneOf = (k: number) => (k < c.step ? "done" : k === c.step ? "now" : undefined);
  return (
    <span className={styles.sSide}>
      <span className={styles.sBadge} data-tone={loud ? c.status : undefined}>{t(STATUS_LABEL[c.status])}</span>
      <span className={styles.sSteps} title={where}>{steps.map((x, k) => <span key={x} data-tone={toneOf(k)} />)}</span>
    </span>
  );
}

type RowProps = { hit: NavHit; index: number; active: boolean; toks: Parameters<typeof highlight>[1]; onPoint: () => void; onPick: () => void };

/** One match: a case with its status and steps, or a person with the way to their profile. */
function SearchRow({ hit, index, active, toks, onPoint, onPick }: RowProps) {
  const t = useT();
  const c = hit.case;
  return (
    <button type="button" role="option" id={"nav-search-" + index} aria-selected={active} className={styles.sRow} onMouseMove={onPoint} onClick={onPick}>
      {c ? kindMark(hit)
        : <span className={styles.sAvatar} data-avatar={avatarTone(hit.title)} aria-hidden="true">{faceInitials(hit.title)}</span>}
      <span className={styles.sBody}>
        <span className={styles.sTitle}>{highlight(hit.title, toks).map((p, k) => (p.hit ? <mark key={k}>{p.t}</mark> : p.t))}</span>
        <span className={styles.sSub}>{hit.sub}{c && <> · {caseAge(t, c)}</>}</span>
      </span>
      {c ? caseSide(t, c)
        : <span className={styles.sSide}><span className={styles.sGo}>{t("shell.searchProfile")} <span aria-hidden="true">›</span></span></span>}
    </button>
  );
}

/** The places to go, while nothing is typed. */
function Places({ onGo }: { onGo: () => void }) {
  const t = useT();
  const { flag, href } = useWorkspace();
  const { role } = useViewer();
  return (
    <div className={styles.sPlaces}>
      <p className={styles.sHeading}>{t("shell.searchGoTo")}</p>
      <div className={styles.sPlaceRow}>
        {simpleNavFor(role, flag).map((p) => (
          <Link key={p.href} className={styles.sPill} href={href(p.href)} onClick={onGo}>{navLabel(t, p.label)}</Link>
        ))}
        <Link className={styles.sPill} href={href("/profile")} onClick={onGo}>{t("shell.myProfile")}</Link>
      </div>
    </div>
  );
}

/** Nothing matches: what to try, and the way out of a filter that hides the matches. */
function NoMatch({ query, hidden, onShowAll }: { query: string; hidden: number; onShowAll: () => void }) {
  const t = useT();
  return (
    <div className={styles.sEmpty}>
      <strong>{t("shell.searchNothing", { query })}</strong>
      <p>{t("shell.searchTry")}</p>
      {hidden > 0 && <button type="button" className={styles.sPill} onClick={onShowAll}>{t("shell.searchShowAll", { count: hidden })}</button>}
    </div>
  );
}

/** The foot: how many matches, and the keys. */
function SearchFoot({ query, found }: { query: string; found: number }) {
  const t = useT();
  return (
    <div className={styles.sFoot}>
      <span role="status" aria-live="polite">{query ? t("shell.searchCount", { count: found }) : t("shell.searchHint")}</span>
      <span className={styles.sKeys} aria-hidden="true">
        <kbd>↑</kbd><kbd>↓</kbd> {t("shell.keyMove")} <kbd>↵</kbd> {t("shell.keyOpen")}
        {" "}<kbd>{"esc"}</kbd> {query ? t("shell.keyClear") : t("shell.keyClose")}
      </span>
    </div>
  );
}

export function NavSearch({ children }: { children: (open: boolean) => React.ReactNode }) {
  const { setPop, setQ } = useShell();
  const t = useT();
  const { q, open, input, list, filter, setCursor, query, toks, matches, count, sections, items, active, close, pick, choose, onKey } = useNavSearch();
  const type = (text: string) => { setQ(text); setCursor(0); };
  const clear = () => { type(""); input.current?.focus(); };

  let n = 0; // running index across the sections, so the cursor walks them top to bottom
  return (
    <div className={styles.navGroup} data-search={open ? "true" : undefined}>
      <span className={styles.searchSpacer} aria-hidden="true" />
      <div className={styles.searchControl}>
        <button type="button" className={styles.searchButton} aria-label={open ? t("shell.searchClose") : t("shell.searchOpen")}
          aria-expanded={open} aria-controls="nh-search" onClick={() => (open ? close() : setPop("search"))}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" />
          </svg>
        </button>
        <div className={styles.searchSlot} aria-hidden={!open}>
          <input ref={input} id="nh-search" className={styles.searchInput} type="text" role="combobox" aria-autocomplete="list" aria-expanded={open}
            aria-controls="nav-search-list" aria-activedescendant={open && items[active] ? "nav-search-" + active : undefined}
            placeholder={t("shell.searchPlaceholder")} aria-label={t("shell.search")} tabIndex={open ? 0 : -1} value={q}
            autoComplete="off" spellCheck={false} onChange={(e) => type(e.target.value)} onKeyDown={onKey} />
          {query && (
            <button type="button" className={styles.searchClear} aria-label={t("shell.searchClear")} tabIndex={open ? 0 : -1} onClick={clear}>×</button>
          )}
        </div>
      </div>
      {children(open)}
      {open && (
        <div className={styles.sPanel}>
          <div className={styles.sFilters} role="group" aria-label={t("shell.searchShow")}>
            {FILTERS.map(([f, label]) => (
              <button key={f} type="button" className={styles.sFilter} aria-pressed={filter === f} onClick={() => choose(f)}>
                {t(label)}{query && count(f) > 0 && <span className={styles.sCount}>{count(f)}</span>}
              </button>
            ))}
          </div>

          <div ref={list} id="nav-search-list" role="listbox" aria-label={t(query ? "shell.searchMatches" : "shell.searchSuggestions")}
            className={styles.sList}>
            {sections.map((sec) => (
              <div key={sec.label} role="group" aria-label={sec.label} className={styles.sSection}>
                <p className={styles.sHeading} aria-hidden="true">{sec.label}</p>
                {sec.items.map((r) => {
                  const i = n++;
                  return (
                    <SearchRow key={r.href} hit={r} index={i} active={i === active} toks={toks}
                      onPoint={() => { if (i !== active) setCursor(i); }} onPick={() => pick(r)} />
                  );
                })}
              </div>
            ))}
            {query && items.length === 0 && (
              <NoMatch query={query} hidden={filter === "all" ? 0 : count("all")} onShowAll={() => choose("all")} />
            )}
          </div>

          {!query && <Places onGo={close} />}
          <SearchFoot query={query} found={matches.length} />
        </div>
      )}
    </div>
  );
}
