# server/actions

Server actions, and only here: every `"use server"` file of the app lives in this folder (docs/ARCHITECTURE.md).
Each action validates its input (zod), checks the session and the role, then calls `features/*` and `lib/db/*`, and
answers with `ActionResult` (`lib/action-result.ts`). A server module that no browser calls (a page's loader, a job, a guard) is a
plain module under `src/server/`, without `"use server"`.
