// Feature flags: NextUp's own rollout switches, as data (like roles.ts). A feature that is not
// ready for everyone ships on for demo companies only - staging, acme, globex and the demo are our
// test stacks, so they see every feature first - and off for everyone else. admin.sellux.ch turns
// it on per company - one customer, then everyone - and off again within two minutes if it
// misbehaves, without a deploy. How a value is decided: src/features/flags/resolve.ts; how it is read: src/server/flags.ts.
//
// Not customer settings. What a company decides for itself (the assistant, its DPA date,
// retention) is CompanyConfig, edited in its own /admin. A flag is ours; the company never sees it.
//
// Adding a flag: one entry below, with who owns it and when it goes - every flag is temporary.
// Once the feature is on for everyone, delete the entry and the `if` around the code.
// Keys are camelCase (the stack sends them to admin, which stores them as they are).
import type { TeamName } from "@nextup/contracts";
import type { Stage } from "@/features/admin/stages";

export type FlagDef = {
  /** What turning it on changes, in one sentence admin can show next to the switch. */
  description: string;
  owner: TeamName;
  /** What a company of each stage gets while admin has not set the flag for it. `demo` is always true (registryProblems). */
  defaults: Record<Stage, boolean>;
  /** YYYY-MM-DD */
  added: string;
  /** YYYY-MM-DD: by then the feature is on for everyone and the flag deleted - or the feature is. */
  removeBy: string;
};

// An entry looks like:
//   shiftRota: {
//     description: "The shift rota page for team leads",
//     owner: "Sam",
//     defaults: { demo: true, sandbox: false, pilot: false, live: false },
//     added: "2026-10-08",
//     removeBy: "2026-12-01",
//   },
export const FLAGS = {
  // docs/plans/2026-10-15_idea-to-project.md, step 1
  discussion: {
    description: "'Discuss first' before a decision: invite people, the author revises, a check-in every 3 days. The company switches the step on its Rules page; admin.sellux.ch keeps this as a kill switch",
    owner: "Kevin",
    defaults: { demo: true, sandbox: true, pilot: true, live: true },
    added: "2026-10-15",
    removeBy: "2026-12-31",
  },
  // docs/plans/2026-10-15_idea-to-project.md, steps 2-5
  projects: {
    description: "After 'Yes, do it' the idea is archived and a project opens: board, measure, reward. The company switches the step on its Rules page; admin.sellux.ch keeps this as a kill switch",
    owner: "Kevin",
    defaults: { demo: true, sandbox: true, pilot: true, live: true },
    added: "2026-10-15",
    removeBy: "2026-12-31",
  },
  // docs/process/AGT.md
  agent: {
    description: "The project agent: the switch on a project, the daily suggestions, the planning run and the reason hint",
    owner: "Victor",
    defaults: { demo: true, sandbox: true, pilot: false, live: false },
    added: "2026-11-12",
    removeBy: "2027-06-30",
  },
  projectPages: {
    description: "Project pages built from tools, in the Jira look (plan PAGES). Off: the tab view of pilot-rc1",
    owner: "Kevin",
    defaults: { demo: true, sandbox: true, pilot: false, live: false },
    added: "2026-11-13",
    removeBy: "2027-03-31",
  },
  // server/scheduler/life.ts: the generated demo company keeps living (features/demo/life)
  musterwerkLife: {
    description: "Musterwerk only: each working day new ideas come in, colleagues decide them around the promise and yes ideas become projects that move. Nobody gets mail from it",
    owner: "Kevin",
    defaults: { demo: true, sandbox: false, pilot: false, live: false },
    added: "2026-11-13",
    removeBy: "2027-06-30",
  },
  // components/projects/overview: Paper "Overview · final + interactions" (OVERVIEW-LIST-FOR-KEVIN.txt)
  // On for every stage since 17 Nov 2026 (Kevin: the list staging shows is the right one, Musterwerk showed the old grouped one).
  // Next: delete this entry, the `if` in ProjectsHub and the old grouped list.
  overviewList: {
    description: "The Projects tab as one Overview list of projects, list or grid, with pills and search. Off: the old list grouped by stage",
    owner: "Sam",
    defaults: { demo: true, sandbox: true, pilot: true, live: true },
    added: "2026-11-16",
    removeBy: "2027-01-31",
  },
  // components/projects/ai: Paper "Project · AI side chat" v2 (PROJECT-AI-FOR-KEVIN.txt)
  projectAi: {
    description: "A project's pages get the NextUp AI side chat: a tab on the right edge that opens a chat column. Off: no tab",
    owner: "Sam",
    defaults: { demo: true, sandbox: true, pilot: false, live: false },
    added: "2026-11-17",
    removeBy: "2027-02-28",
  },
  // components/ideas/ai: Paper "NextUp AI open" (35DI-1), Kevin 4 Dec 2026. The AI gate still decides who answers.
  ideaAi: {
    description: "An idea's page gets the NextUp AI side chat, which answers about that idea through the assistant. Off: no tab",
    owner: "Sam",
    defaults: { demo: true, sandbox: true, pilot: false, live: false },
    added: "2026-12-04",
    removeBy: "2027-03-31",
  },
} as const satisfies Record<string, FlagDef>;

export type FlagKey = keyof typeof FLAGS;
