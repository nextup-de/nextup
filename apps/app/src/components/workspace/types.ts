// What the workspace hands to its screens, in five parts (contexts.ts holds the hook of each).
import type { Role } from "@/config/roles";
import type { FlagKey } from "@/config/flags";
import type { Me } from "@/features/auth/identity";
import type { EventLog } from "@/features/cases/events";
import type { State } from "@/features/cases/reducer";
import type { DayFmt } from "@/features/cases/rows";
import type { Persona, RolePersona, Seed } from "@/features/company/types";
import type { Dots } from "@/features/design/dots";
import type { DemoData } from "@/features/metrics";
import type { Locale } from "@/i18n";
import type { CaseActs } from "./acts/case-acts";
import type { ProjectAct } from "./acts/project-acts";
import type { SampleContent } from "./samples";

export type Pop = "search" | "decisions" | "me" | "sort" | "filter" | "bell";
type SheetKind = "no" | "ask" | "reply" | "hand" | "assign" | "askIdea" | "discuss" | "invite" | "checkin" | "accept" | "merge"; // the last five: components/shell/LoopSheets.tsx
export type Sheet = { kind: SheetKind; id: string; text: string; picked: string | null; people: string[] };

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
  /** Where the account menu leads to the IT console, or nothing for someone who has none (server/read-models/people.ts). */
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

/** useWorkspace(): the company and everything derived from its log. */
export type Workspace = {
  tenant: TenantInfo;
  seed: Seed;
  ready: boolean;
  serverMode: boolean; // a session and Postgres behind the page; false = the localStorage demo
  S: State; D: DemoData; log: EventLog;
  demo: boolean; // the company's own demo content is shown
  sampleData: boolean; // the Demo data switch is on and this tab shows the sample data (demoParts.ts)
  samples: SampleContent | null; // what a screen shows for it, and for the files of a project no server knows; null in a workspace without a demo
  motion: boolean; // animations on or off in this browser (html[data-motion])
  dept: string; matches: (depts: readonly string[]) => boolean; deptName: (id: string) => string;
  /** Server mode: fetch a case outside the shipped window and merge it into the log; false when the viewer may not open it. */
  loadCase: (id: string) => Promise<boolean>;
  /** A feature flag for this company (src/config/flags.ts); without a value from the server, its demo default. */
  flag: (key: FlagKey) => boolean;
  locale: Locale;
  f: DayFmt; // demo day offset -> "today" / "12 Sep"
  href: (path: string) => string; // "/ideas?id=i1" -> "/acme/ideas?id=i1"
};

/** useViewer(): who is looking and acting. */
export type Viewer = {
  role: Role;
  leadAs: string | null; // a seat id: looking at the leader screens as that desk (dev panel)
  persona: { role: RolePersona; who: Persona }; actor: string; actorUserId: string | null; me: Me; email: string | null;
  logout: () => void;
};

/** useLook(): the company as this viewer sees it, for the readers that need both (who may open what, whose desk it is). Read only. */
export type Look = Workspace & Viewer;

/** The acts that are no case's and no project's: an idea's question, approval and funding, the clock. */
export type CoreActs = {
  askIdea: (ideaId: string, text: string) => void;
  approve: (ideaId: string, team: string[], note: string) => void;
  fund: (ideaId: string, team: string[], note: string) => void;
  advanceDay: (by?: number) => void;
};

export type Act = CoreActs & CaseActs & { project: ProjectAct };

/** useShell(): opens and closes the shell's passing things. What they show is read through useShellState(), useSheet() and useSearchText(). */
export type Shell = {
  setQ: (q: string) => void; setPop: (p: Pop | null) => void; togglePop: (p: Pop) => void;
  openSheet: (kind: SheetKind, id: string, init?: Partial<Sheet>) => void; closeSheet: () => void; patchSheet: (p: Partial<Sheet>) => void;
  showToast: (msg: string) => void; setDev: (b: boolean) => void;
};

/** The shell's passing state: the open popover, whether the input sheet is open, the toast, the dev panel. */
export type ShellState = { pop: Pop | null; sheetOpen: boolean; toast: string | null; dev: boolean };

/** useDemoTools(): the dev panel's switches, for the dev panel only. A company with real people has none, and the hook throws there. */
export type DemoTools = {
  setRole: (r: Role) => void; setLeadAs: (seatId: string) => void;
  toggleDemo: () => void; setDept: (id: string) => void;
  motion: boolean; setMotion: (on: boolean) => void; // animations on/off (html[data-motion])
  roundCorners: boolean; setRoundCorners: (on: boolean) => void; // old round corners (html[data-corners])
  blackAccent: boolean; setBlackAccent: (on: boolean) => void; // the old black accent instead of blue (html[data-accent])
  dots: Dots; dotsCustom: boolean; setDots: (patch: Partial<Dots>) => void; resetDots: () => void; // the Ground's dot grid
  resetDemo: () => void; deleteAdded: () => void; copySnippet: () => void;
  /** Add a running sample project led by the viewer, kept in this browser; returns its id. */
  addSampleProject: () => string;
};
