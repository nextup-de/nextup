# components

React only. Receive view models as props, render, emit events. No data fetching, no direct feature calls except pure helpers.

- `ui/` primitives (Button, Field, Divider) on top of the global nh-* classes, and the shared page elements in `ui/elements/`
- `auth/` AuthShell + form pieces for the login flow
- `shell/` the authenticated chrome (rail, top bar, input sheet)
- `workspace/` the client state every company page shares, in five parts: `useWorkspace()` (company and log), `useViewer()`, `useAct()`,
  `useShell()` and `useDemoTools()` (the dev panel only). A screen takes only the part it needs; `useLook()` is
  the company and the viewer together, for the readers in `workspace/derive.ts` and the like.
- `dashboard/{leader,team,shared}` the older role views and what they share
- `demo/` the click-through demo's own frame and tools (its data: `src/features/demo/`)
- one folder per area of the app: `ideas/`, `cases/`, `projects/`, `inbox/`, `settings/`, `setup/`, `floor/`, `admin/`, ...
