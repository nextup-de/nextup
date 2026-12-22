"use client";
// The one place the dashboard's client state lives. Port of the state half of the legacy
// Component class (legacy/demo/js/dashboard.js): the event log, the persona being viewed,
// demo data on/off, the department scope, search, popovers, the input sheet and the toast.
//
// Rule carried over: UI code changes domain state only through `act.*`, which appends one
// event as the current persona. Everything shown is reduce(seed, log) - see features/cases.
// Two modes, one context:
//   server mode (a `viewer` prop, i.e. a real session) - the log comes from Postgres, every
//     act.* appends through a server action, and everyone looking at the company sees it.
//   local mode (no viewer) - the original localStorage demo, kept because `npm run dev`, the CI
//     build and the no-database path all have to keep working.
// The dev-panel settings (demo on/off, department) stay in localStorage either way: they are
// per-viewer preferences, not facts.
//
// Two constraints shaped this file, both load-bearing:
//   * act.raise/cosign/affect are consumed SYNCHRONOUSLY for their return values
//     (the idea studio passes the new id straight to saveShots). So emit() pushes onto a pending queue
//     synchronously and only then fires the server action.
//   * `ready` must stay false on the server and flip after hydration, or ten views that gate on
//     it start rendering dates during SSR and every page hydration-mismatches at once.
//
// The parts live next to it: the seed and log in useDemoLog, the page look in usePageLook, the shell's passing state in
// useShellUi, who is acting in usePersona, the one append in useEmit, switching person in usePersonaSwitch, the dev
// panel's tools in useDevTools, the access check and the server-mode poll in useAccessAndRefresh.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Role } from "@/config/roles";
import { FLAGS, type FlagKey } from "@/config/flags";
import type { Me } from "@/features/auth/identity";
import type { EventLog } from "@/features/cases/events";
import { reduce, type State } from "@/features/cases/reducer";
import { dayFormatter, type DayFmt } from "@/features/cases/rows";
import { sampleFolderLinks, withSampleFolders } from "@/features/demo/sample-data";
import type { Persona, RolePersona, Seed } from "@/features/demo/types";
import { normalizeDots, type Dots } from "@/features/design/dots";
import { counts, demoData, type Counts, type DemoData } from "@/features/metrics";
import { getServerSnapshot, getSnapshot, setPrefs, subscribe, updateLog } from "@/lib/demo-log";
import { deptName as deptNameOf } from "@/lib/utils/format";
import type { ActDeps } from "./demo/act-deps";
import { caseActs, type CaseActs } from "./demo/case-acts";
import { projectActs, type ProjectAct } from "./demo/project-acts";
import { useLocale, useT } from "@/i18n/client";
import type { Locale } from "@/i18n";
import { rememberDays, roleFromPath } from "./providerHelpers";
import { useAccessAndRefresh } from "./useAccessAndRefresh";
import { useDemoLog } from "./useDemoLog";
import { useDevTools } from "./useDevTools";
import { useEmit } from "./useEmit";
import { usePageLook } from "./usePageLook";
import { usePersona } from "./usePersona";
import { usePersonaSwitch } from "./usePersonaSwitch";
import { useShellUi } from "./useShellUi";

export type Pop = "search" | "decisions" | "me" | "sort" | "filter" | "bell";
type SheetKind = "no" | "ask" | "reply" | "hand" | "assign" | "askIdea" | "discuss" | "invite" | "checkin" | "accept" | "merge"; // the last five: components/shell/LoopSheets.tsx
export type Sheet = { kind: SheetKind; id: string; text: string; picked: string | null; people: string[] };

/** The acts that are no case's and no project's: the idea's co-sign, its approval and funding, the clock. */
export type CoreActs = {
  cosign: (ideaId: string) => boolean; // true when the co-sign was added, false when withdrawn
  askIdea: (ideaId: string, text: string) => void;
  approve: (ideaId: string, team: string[], note: string) => void;
  fund: (ideaId: string, team: string[], note: string) => void;
  advanceDay: (by?: number) => void;
};

export type Act = CoreActs & CaseActs & { project: ProjectAct };

export type DemoContext = {
  tenant: TenantInfo;
  seed: Seed;
  ready: boolean;
  serverMode: boolean; // a session and Postgres behind the page; false = the localStorage demo
  S: State; D: DemoData; N: Counts; log: EventLog;
  role: Role; setRole: (r: Role) => void;
  leadAs: string | null; setLeadAs: (seatId: string) => void; // a seat id (looking at the leader screens as that desk)
  persona: { role: RolePersona; who: Persona }; actor: string; actorUserId: string | null; me: Me; email: string | null;
  demo: boolean; toggleDemo: () => void;
  sampleData: boolean; // the Demo data switch is on and this tab shows the sample data (features/demo/sample-data.ts)
  motion: boolean; setMotion: (on: boolean) => void; // animations on/off, from the dev panel (html[data-motion])
  roundCorners: boolean; setRoundCorners: (on: boolean) => void; // old round corners, from the dev panel (html[data-corners])
  blackAccent: boolean; setBlackAccent: (on: boolean) => void; // the old black accent instead of blue, from the dev panel (html[data-accent])
  dots: Dots; dotsCustom: boolean; setDots: (patch: Partial<Dots>) => void; resetDots: () => void; // the Ground's dot grid, from the dev panel
  dept: string; setDept: (id: string) => void; matches: (depts: readonly string[]) => boolean; deptName: (id: string) => string;
  // What these change is read through useShellState(), useSheet() and useSearchText().
  setQ: (q: string) => void; setPop: (p: Pop | null) => void; togglePop: (p: Pop) => void;
  openSheet: (kind: SheetKind, id: string, init?: Partial<Sheet>) => void; closeSheet: () => void; patchSheet: (p: Partial<Sheet>) => void;
  showToast: (msg: string) => void; setDev: (b: boolean) => void;
  act: Act;
  /** Server mode: fetch a case outside the shipped window and merge it into the log; false when the viewer may not open it. */
  loadCase: (id: string) => Promise<boolean>;
  /** A feature flag for this company (src/config/flags.ts); without a value from the server, its demo default. */
  flag: (key: FlagKey) => boolean;
  resetDemo: () => void; deleteAdded: () => void; copySnippet: () => void; logout: () => void;
  /** Dev panel: add a running sample project led by the viewer, kept in this browser; returns its id. */
  addSampleProject: () => string;
  locale: Locale;
  f: DayFmt; // demo day offset -> "today" / "12 Sep"
  href: (path: string) => string; // "/ideas?id=i1" -> "/acme/ideas?id=i1"
};

/** The shell's passing state: the open popover, whether the input sheet is open, the toast, the dev panel. */
export type ShellState = { pop: Pop | null; sheetOpen: boolean; toast: string | null; dev: boolean };

const Ctx = createContext<DemoContext | null>(null);
const ShellCtx = createContext<ShellState>({ pop: null, sheetOpen: false, toast: null, dev: false });
const SheetCtx = createContext<Sheet | null>(null);
const SearchCtx = createContext("");

export function useDemo(): DemoContext {
  const c = useContext(Ctx);
  if (!c) throw new Error("useDemo() outside <DemoProvider>");
  return c;
}

// What changes while somebody types or a popover opens has contexts of its own, so useDemo()'s many readers do not render with it.
export const useShellState = (): ShellState => useContext(ShellCtx);
/** The open input sheet with its text; null when none is open. */
export const useSheet = (): Sheet | null => useContext(SheetCtx);
/** The text in the shell's search box. */
export const useSearchText = (): string => useContext(SearchCtx);

// What the shell knows about the company: slug + name for chrome, and the people - used for the
// email in the profile menu, and (in server mode) to switch person from the dev panel.
export type TenantInfo = {
  slug: string;
  /**
   * What links put in front of a company path: "/acme" in path mode, "" where the company is the
   * host (subdomain, single). Computed on the server (features/tenant/urls companyPrefix) - the
   * browser does not see TENANT_MODE.
   */
  prefix: string;
  name: string;
  users?: { id?: string; name: string; email: string; role?: Role }[];
  /** Person pages the viewer may open: user id -> display label. Empty without a database. */
  personLinks?: Record<string, string>;
  /** Former members: user id -> pseudonym. Event actors resolve through it (features/cases/actor-label). */
  actorLabels?: Record<string, string>;
  /** Nothing fills this any more, so no real names reach the browser. Kept optional for components that still read it. */
  hiddenPeople?: string[];
  /** Where the account menu leads to the IT console, or nothing for someone who has none (lib/db/people.ts). */
  consoleHref?: string | null;
  /** False for a company with real people: no dev panel, and `users` is only the viewer. */
  demoTools?: boolean;
  // Demo data until the dev panel switches it: on for the static demo and the demo test suite, off elsewhere.
  demoDataDefault?: boolean;
  /** The company's feature flags (features/flags flagsFor), resolved on the server. */
  flags?: Partial<Record<FlagKey, boolean>>;
};

/** The signed-in person. Present only in server mode. */
export type ViewerInfo = { userId: string; name: string; handle: string | null; role: Role; line?: string };

type Props = {
  tenant: TenantInfo;
  seed: Seed;
  /** Server mode: the company's log out of Postgres. */
  initialLog?: EventLog;
  /** Server mode: who is signed in. Absent means the localStorage demo. */
  viewer?: ViewerInfo | null;
  /** Server mode: what the log stood at when it was read (lib/db/viewer-changes.ts); the poll refreshes on another one. */
  changeMark?: string;
  children: React.ReactNode;
};

export function DemoProvider({ tenant, seed: shippedSeed, initialLog, viewer, changeMark, children }: Props) {
  const serverMode = Boolean(viewer);
  const router = useRouter();
  const pathname = usePathname();
  const slug = tenant.slug;
  const prefix = tenant.prefix;
  const appPath = prefix && pathname.startsWith(prefix) ? pathname.slice(prefix.length) || "/" : pathname;

  // What this browser remembers: the dev-panel settings, and (local mode only) the event log.
  const persisted = useSyncExternalStore(subscribe, () => getSnapshot(slug), getServerSnapshot);

  // Client-only, in BOTH modes: false during SSR, true once this browser has hydrated. Ten views
  // gate their date rendering on it, so making it true on the server would hydration-mismatch
  // every page at once. The external store already has exactly this shape, so no effect is needed.
  const ready = persisted.loaded;
  const [, startTransition] = useTransition();

  // The guess is made once per page load, so following a link (/raise -> /cases/x) keeps the persona.
  const [guessedRole] = useState(() => roleFromPath(appPath));
  // Server mode: the role is the session's, not a client preference - that is the whole point of
  // enforcing it in proxy.ts.
  const role: Role = viewer ? viewer.role : (persisted.prefs.role ?? guessedRole);

  const { seed, log, sampleData, setPending, setLoaded } = useDemoLog({ tenant, shippedSeed, initialLog, viewer, persisted, role });

  // A seat id; an old stored name is not a seat of this company, so it reads as none.
  const leadAs = serverMode ? null : (seed.seats.some((s) => s.id === persisted.prefs.leadAs) ? persisted.prefs.leadAs ?? null : null);
  // Demo figures only make sense next to demo content: a company without any (the empty template)
  // never shows the handoff's stand-in numbers, whatever the toggle says.
  const hasDemoContent = seed.problems.length + seed.ideas.length + seed.initiatives.length + seed.outcomes.length + seed.cases.length > 0;
  // A company with real people has no dev panel: its lists read through this switch, so for it the switch stays on.
  const demo = hasDemoContent && (tenant.demoTools === false || (persisted.prefs.demo ?? tenant.demoDataDefault ?? false));
  const dept = persisted.prefs.dept ?? "PRD";
  const { motion, roundCorners, blackAccent, dots, dotsCustom } = usePageLook(persisted.prefs);

  const [today] = useState(() => new Date()); // views render dates only once `ready`, so server/client never disagree on screen
  const leavingRef = useAccessAndRefresh({ ready, role, appPath, router, prefix, slug, serverMode, changeMark });
  const { q, sheet, shell, setQ, setPop, togglePop, setSheet, openSheet, closeSheet, patchSheet, setDev, showToast, closeAll } = useShellUi();

  const S = useMemo(() => reduce(seed, log), [seed, log]);
  // A sample project opened in this browser (a yes, the dev panel's Add sample project) gets its folder, as a real one does
  // from the folder job.
  useEffect(() => {
    if (ready && sampleFolderLinks(S.projects).length > 0) updateLog(slug, (prev) => withSampleFolders(prev, S.projects, log.day));
  }, [ready, S.projects, slug, log.day]);
  const D = useMemo(() => demoData(seed, S, demo), [seed, S, demo]);
  const N = useMemo(() => counts(seed, D), [seed, D]);

  const t = useT();
  const locale = useLocale();
  const deptName = useCallback((id: string) => deptNameOf(seed.depts, id), [seed.depts]);
  const { persona, actor, actorUserId, me, email } = usePersona({ seed, role, leadAs, deptName, viewer, t, tenant });
  const emit = useEmit({ serverMode, slug, S, persona, seed, actorUserId, log, showToast, setPending, startTransition });

  // Composer (docs/process/README.md): a phase adds acts to demo/<area>-acts.ts, never here.
  const act = useMemo<Act>(() => {
    const deps: ActDeps = { emit, S, seed, serverMode, slug, actor, actorUserId, log };
    const coreActs: CoreActs = {
      cosign: (ideaId) => {
        const already = actorUserId !== null && (S.ideas.find((x) => x.id === ideaId)?.cosigners.some((x) => x.userId === actorUserId) ?? false);
        emit(already ? "idea.uncosigned" : "idea.cosigned", ideaId);
        return !already;
      },
      askIdea: (ideaId, text) => emit("idea.asked", ideaId, { text }),
      approve: (ideaId, team, note) => emit("idea.approved", ideaId, { team, note }),
      fund: (ideaId, team, note) => emit("idea.funded", ideaId, { team, note }),
      advanceDay: (by) => emit("day.advanced", null, { by: by ?? 1 }),
    };
    return { ...coreActs, ...caseActs(deps), project: projectActs(deps) };
  }, [emit, S, seed, serverMode, slug, actor, actorUserId, log]);

  const flags = tenant.flags;
  const flag = useCallback((key: FlagKey) => flags?.[key] ?? FLAGS[key].defaults.demo, [flags]);

  const href = useCallback((path: string) => prefix + path, [prefix]);
  const { setRole, setLeadAs, logout } = usePersonaSwitch({ seed, slug, dept, serverMode, tenant, router, href, leavingRef, closeAll, setSheet, showToast, startTransition });
  const { resetDemo, deleteAdded, addSampleProject, copySnippet, loadCase } = useDevTools({ slug, serverMode, S, t, actorUserId, persona, emit, setQ, setPop, setSheet, showToast, setLoaded, startTransition });

  const f = useMemo<DayFmt>(() => rememberDays(dayFormatter(today, S.day, locale, seed.clock)), [today, S.day, locale, seed.clock]);

  const matches = useCallback((depts: readonly string[]) => dept === "All" || depts.includes(dept), [dept]);
  const prefActs = useMemo(() => ({
    toggleDemo: () => setPrefs(slug, { demo: !demo }),
    setMotion: (on: boolean) => setPrefs(slug, { motion: on }),
    setRoundCorners: (on: boolean) => setPrefs(slug, { roundCorners: on }),
    setBlackAccent: (on: boolean) => setPrefs(slug, { blackAccent: on }),
    setDots: (patch: Partial<Dots>) => setPrefs(slug, normalizeDots({ ...dots, ...patch })),
    resetDots: () => setPrefs(slug, { dotsStrength: undefined, dotSpacing: undefined }),
    setDept: (id: string) => setPrefs(slug, { dept: id }),
  }), [slug, demo, dots]);

  // One object for as long as nothing in it changes: every reader of useDemo() renders when it is a new one.
  const value = useMemo<DemoContext>(() => ({
    tenant, seed, ready, serverMode, S, D, N, log,
    role, setRole, leadAs, setLeadAs, persona, actor, actorUserId, me, email,
    demo, sampleData, motion, roundCorners, blackAccent, dots, dotsCustom, dept, matches, deptName, ...prefActs,
    setQ, setPop, togglePop, openSheet, closeSheet, patchSheet, showToast, setDev,
    act, loadCase, flag, resetDemo, deleteAdded, copySnippet, logout, addSampleProject, locale, f, href,
  }), [
    tenant, seed, ready, serverMode, S, D, N, log,
    role, setRole, leadAs, setLeadAs, persona, actor, actorUserId, me, email,
    demo, sampleData, motion, roundCorners, blackAccent, dots, dotsCustom, dept, matches, deptName, prefActs,
    setQ, setPop, togglePop, openSheet, closeSheet, patchSheet, showToast, setDev,
    act, loadCase, flag, resetDemo, deleteAdded, copySnippet, logout, addSampleProject, locale, f, href,
  ]);

  return (
    <Ctx.Provider value={value}>
      <ShellCtx.Provider value={shell}>
        <SheetCtx.Provider value={sheet}>
          <SearchCtx.Provider value={q}>{children}</SearchCtx.Provider>
        </SheetCtx.Provider>
      </ShellCtx.Provider>
    </Ctx.Provider>
  );
}
