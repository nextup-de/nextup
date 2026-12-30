// What a demo plugs into the workspace. Only the shape, and the workspace without one: a company with real people runs on its own
// data and its server alone. The demo brings its parts itself (components/demo/DemoWorkspace.tsx); nothing here knows them.
import type { TransitionStartFunction } from "react";
import type { useRouter } from "next/navigation";
import type { Role } from "@/config/roles";
import type { CaseEvent } from "@/features/cases/events";
import type { State } from "@/features/cases/reducer";
import type { Seed } from "@/features/company/types";
import type { T } from "@/i18n";
import type { SampleContent } from "./samples";
import type { DemoTools, Pop, Sheet, TenantInfo, Viewer, ViewerInfo } from "./types";
import type { useEmit } from "./useEmit";
import type { usePageLook } from "./usePageLook";

export type SampleLayerArgs = { tenant: TenantInfo; shippedSeed: Seed; day: number; viewer?: ViewerInfo | null; role: Role };
export type SampleLayer = {
  /** The Demo data switch as somebody set it in this tab; undefined while nobody touched it. */
  switched: boolean | undefined;
  /** This tab shows the sample data. */
  sampleData: boolean;
  /** The seed with the sample data in it; null without. */
  sampleSeed: Seed | null;
  /** With a server: which of this browser's own events count. */
  keepsHere: (e: CaseEvent) => boolean;
};

/** What the provider has in hand for the dev panel's switches. */
export type DemoToolsArgs = {
  slug: string; serverMode: boolean; tenant: TenantInfo; seed: Seed; S: State; t: T; dept: string; demo: boolean;
  actorUserId: string | null; persona: Viewer["persona"]; emit: ReturnType<typeof useEmit>; look: ReturnType<typeof usePageLook>;
  router: ReturnType<typeof useRouter>; href: (path: string) => string; startTransition: TransitionStartFunction;
  setQ: (q: string) => void; setPop: (p: Pop | null) => void; setSheet: (s: Sheet | null) => void; closeAll: () => void; showToast: (msg: string) => void;
};

/** The three `use…` are hooks: the provider calls each once per render, so one provider keeps the same parts for good. */
export type DemoParts = {
  samples: SampleContent | null;
  useSampleLayer: (args: SampleLayerArgs) => SampleLayer;
  /** Gives the sample projects opened in this browser their folder. */
  useSampleFolders: (ready: boolean, projects: State["projects"], slug: string, day: number) => void;
  /** The dev panel's switches; null where there is no panel. */
  useTools: (args: DemoToolsArgs) => DemoTools | null;
  /** Log out: what this tab holds for the person who leaves. */
  forget: (slug: string) => void;
};

const NO_LAYER: SampleLayer = { switched: undefined, sampleData: false, sampleSeed: null, keepsHere: () => false };

export const NO_DEMO: DemoParts = { samples: null, useSampleLayer: () => NO_LAYER, useSampleFolders: () => {}, useTools: () => null, forget: () => {} };
