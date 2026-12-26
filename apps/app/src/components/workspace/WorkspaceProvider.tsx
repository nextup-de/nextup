"use client";
// The one place the workspace's client state lives, for the real app and for the demo alike: the event log, the persona
// being viewed, demo data on/off, the department scope, search, popovers, the input sheet and the toast.
//
// UI code changes domain state only through `act.*`, which appends one
// event as the current persona. Everything shown is reduce(seed, log) - see features/cases.
// Two modes, the same five parts (contexts.ts):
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
// The parts live next to it: the seed and log in useCompanyLog, the page look in usePageLook, the shell's passing state in
// useShellUi, who is acting in usePersona, the one append in useEmit, leaving in useLogout, the access check and the
// server-mode poll in useAccessAndRefresh. The demo's parts - the sample data, switching person, the dev panel's tools -
// come from components/demo/workspace.ts and from nowhere else.
import { useCallback, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Role } from "@/config/roles";
import { FLAGS, type FlagKey } from "@/config/flags";
import type { EventLog } from "@/features/cases/events";
import { reduce } from "@/features/cases/reducer";
import type { ShellHeld } from "@/features/cases/shell-news";
import { dayFormatter, type DayFmt } from "@/features/cases/rows";
import type { Seed } from "@/features/company/types";
import { normalizeDots, type Dots } from "@/features/design/dots";
import { counts, demoData } from "@/features/metrics";
import {
  clearDemoSwitch, SAMPLES, setDemoSwitch, useDemoToolbox, usePersonaSwitch, useSampleFolders, useSampleLayer,
} from "@/components/demo/workspace";
import { browserPrefs, setPrefs } from "@/lib/browser-prefs";
import { localLog } from "@/lib/local-log";
import { deptName as deptNameOf } from "@/lib/utils/format";
import { useLocale, useT } from "@/i18n/client";
import type { ActDeps } from "./acts/act-deps";
import { caseActs } from "./acts/case-acts";
import { projectActs } from "./acts/project-acts";
import { ActCtx, DemoToolsCtx, SearchCtx, SheetCtx, ShellActsCtx, ShellStateCtx, ViewerCtx, WorkspaceCtx } from "./contexts";
import { rememberDays, roleFromPath } from "./providerHelpers";
import type { Act, CoreActs, DemoTools, Shell, TenantInfo, Viewer, ViewerInfo, Workspace } from "./types";
import { useAccessAndRefresh } from "./useAccessAndRefresh";
import { useAppend } from "./useAppend";
import { useCompanyLog } from "./useCompanyLog";
import { useEmit } from "./useEmit";
import { useLogout } from "./useLogout";
import { usePageLook } from "./usePageLook";
import { usePersona } from "./usePersona";
import { useShellUi } from "./useShellUi";

type Props = {
  tenant: TenantInfo;
  seed: Seed;
  /** Server mode: the company's log out of Postgres. */
  initialLog?: EventLog;
  /** Server mode: who is signed in. Absent means the localStorage demo. */
  viewer?: ViewerInfo | null;
  /** Server mode: what the log and the rest stood at when they were read (server/shell-news.ts); the poll refreshes on another mark. */
  held?: ShellHeld;
  children: React.ReactNode;
};

const noChange = () => () => {};

export function WorkspaceProvider({ tenant, seed: shippedSeed, initialLog, viewer, held, children }: Props) {
  const serverMode = Boolean(viewer);
  const router = useRouter();
  const pathname = usePathname();
  const slug = tenant.slug;
  const prefix = tenant.prefix;
  const appPath = prefix && pathname.startsWith(prefix) ? pathname.slice(prefix.length) || "/" : pathname;

  // What this browser remembers: the preferences, and the event log (local mode, sample data).
  const prefs = useSyncExternalStore(browserPrefs.subscribe, () => browserPrefs.get(slug), browserPrefs.getServer);
  const keptLog = useSyncExternalStore(localLog.subscribe, () => localLog.get(slug), localLog.getServer);

  // Client-only, in BOTH modes: false during SSR, true once this browser has hydrated. Ten views
  // gate their date rendering on it, so making it true on the server would hydration-mismatch
  // every page at once. It flips in the same render as the stores above, so no effect is needed.
  const ready = useSyncExternalStore(noChange, () => true, () => false);
  const [, startTransition] = useTransition();

  // The guess is made once per page load, so following a link (/raise -> /cases/x) keeps the persona.
  const [guessedRole] = useState(() => roleFromPath(appPath));
  // Server mode: the role is the session's, not a client preference - that is the whole point of
  // enforcing it in proxy.ts.
  const role: Role = viewer ? viewer.role : (prefs.role ?? guessedRole);

  const sample = useSampleLayer({ tenant, shippedSeed, day: initialLog?.day ?? 0, viewer, role });
  const { sampleData } = sample;
  const { seed, log, setPending, loadCase, tab } = useCompanyLog({
    slug, serverMode, shippedSeed, initialLog, held, localLog: keptLog, keepsHere: sample.keepsHere, sampleSeed: sample.sampleSeed,
  });

  // A seat id; an old stored name is not a seat of this company, so it reads as none.
  const leadAs = serverMode ? null : (seed.seats.some((s) => s.id === prefs.leadAs) ? prefs.leadAs ?? null : null);
  // Demo figures only make sense next to demo content: a company without any (the empty template)
  // never shows the handoff's stand-in numbers, whatever the toggle says.
  const hasDemoContent = seed.problems.length + seed.ideas.length + seed.initiatives.length + seed.outcomes.length + seed.cases.length > 0;
  // A company with real people has no dev panel: its lists read through this switch, so for it the switch stays on.
  const demo = hasDemoContent && (tenant.demoTools === false || (sample.switched ?? tenant.demoDataDefault ?? false));
  const dept = prefs.dept ?? "PRD";
  const { motion, roundCorners, blackAccent, dots, dotsCustom } = usePageLook(prefs);

  const [today] = useState(() => new Date()); // views render dates only once `ready`, so server/client never disagree on screen
  const leavingRef = useAccessAndRefresh({ ready, role, appPath, router, prefix, slug, serverMode, tab });
  const append = useAppend({ appPath, tab, refresh: router.refresh });
  const { q, sheet, shell, setQ, setPop, togglePop, setSheet, openSheet, closeSheet, patchSheet, setDev, showToast, closeAll } = useShellUi();

  const S = useMemo(() => reduce(seed, log), [seed, log]);
  useSampleFolders(ready, S.projects, slug, log.day);
  const D = useMemo(() => demoData(seed, S, demo), [seed, S, demo]);
  const N = useMemo(() => counts(seed, D), [seed, D]);

  const t = useT();
  const locale = useLocale();
  const deptName = useCallback((id: string) => deptNameOf(seed.depts, id), [seed.depts]);
  const { persona, actor, actorUserId, me, email } = usePersona({ seed, role, leadAs, deptName, viewer, t, tenant });
  const emit = useEmit({ serverMode, slug, S, persona, seed, actorUserId, log, showToast, setPending, startTransition, append });

  // Composer (docs/process/README.md): a phase adds acts to acts/<area>-acts.ts, never here.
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
  const logout = useLogout({ slug, serverMode, router, href, leavingRef, forget: clearDemoSwitch, closeAll, setSheet, startTransition });
  const { setRole, setLeadAs } = usePersonaSwitch({ seed, slug, dept, serverMode, tenant, router, href, closeAll, showToast, startTransition });
  const { resetDemo, deleteAdded, addSampleProject, copySnippet } = useDemoToolbox({
    slug, serverMode, S, t, actorUserId, persona, emit, setQ, setPop, setSheet, showToast, startTransition,
  });

  const f = useMemo<DayFmt>(() => rememberDays(dayFormatter(today, S.day, locale, seed.clock)), [today, S.day, locale, seed.clock]);

  const matches = useCallback((depts: readonly string[]) => dept === "All" || depts.includes(dept), [dept]);
  const prefActs = useMemo(() => ({
    toggleDemo: () => setDemoSwitch(slug, !demo),
    setMotion: (on: boolean) => setPrefs(slug, { motion: on }),
    setRoundCorners: (on: boolean) => setPrefs(slug, { roundCorners: on }),
    setBlackAccent: (on: boolean) => setPrefs(slug, { blackAccent: on }),
    setDots: (patch: Partial<Dots>) => setPrefs(slug, normalizeDots({ ...dots, ...patch })),
    resetDots: () => setPrefs(slug, { dotsStrength: undefined, dotSpacing: undefined }),
    setDept: (id: string) => setPrefs(slug, { dept: id }),
  }), [slug, demo, dots]);

  // One object per part for as long as nothing in it changes: its readers render when it is a new one.
  const workspace = useMemo<Workspace>(() => ({
    tenant, seed, ready, serverMode, S, D, N, log, demo, sampleData, samples: SAMPLES, dept, matches, deptName, loadCase, flag, locale, f, href,
  }), [tenant, seed, ready, serverMode, S, D, N, log, demo, sampleData, dept, matches, deptName, loadCase, flag, locale, f, href]);
  const viewing = useMemo<Viewer>(() => ({ role, leadAs, persona, actor, actorUserId, me, email, logout }), [role, leadAs, persona, actor, actorUserId, me, email, logout]);
  const shellActs = useMemo<Shell>(() => ({ setQ, setPop, togglePop, openSheet, closeSheet, patchSheet, showToast, setDev }), [setQ, setPop, togglePop, openSheet, closeSheet, patchSheet, showToast, setDev]);
  const demoTools = useMemo<DemoTools>(() => ({
    setRole, setLeadAs, motion, roundCorners, blackAccent, dots, dotsCustom, ...prefActs, resetDemo, deleteAdded, copySnippet, addSampleProject,
  }), [setRole, setLeadAs, motion, roundCorners, blackAccent, dots, dotsCustom, prefActs, resetDemo, deleteAdded, copySnippet, addSampleProject]);

  return (
    <WorkspaceCtx.Provider value={workspace}>
      <ViewerCtx.Provider value={viewing}>
        <ActCtx.Provider value={act}>
          <ShellActsCtx.Provider value={shellActs}>
            <DemoToolsCtx.Provider value={demoTools}>
              <ShellStateCtx.Provider value={shell}>
                <SheetCtx.Provider value={sheet}>
                  <SearchCtx.Provider value={q}>{children}</SearchCtx.Provider>
                </SheetCtx.Provider>
              </ShellStateCtx.Provider>
            </DemoToolsCtx.Provider>
          </ShellActsCtx.Provider>
        </ActCtx.Provider>
      </ViewerCtx.Provider>
    </WorkspaceCtx.Provider>
  );
}
