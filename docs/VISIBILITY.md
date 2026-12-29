# Visibility: who receives which case

Plan VIS (`docs/plans/2026-11-02_pilot-pages/build-plans/VIS/PLAN.md`). The server decides what a browser may
know; the browser never gets a case its person may not open.

## The rule

`apps/app/src/features/cases/visibility.ts` is the only place that decides. A viewer may open a case when one of
these holds:

- they raised it, or it is on their desk, or they are invited, or they are on a project it opened or joined;
- the raiser's choice lets them: `everyone`; `custom` with their user id or one of their units; `private` lets nobody
  else in (not a manager either);
- with no choice: a manager always, a leader when the raiser's seat reports to one of the leader's roles, a member never.
  A raiser without a seat (the directory creates none): their active manager, or without one the head of the unit their
  department names. A person without a seat also counts in that unit for a `custom` audience.

People are matched by user id, seat id, role id and org unit id, never by display name.

A case with `private` or `custom` stays inside the app: not in API v1, not in a webhook, not in `GET /api/[company]/events`; the same goes for a project it became or joined, also while the yes still waits for approval. Its title is not in the list of earlier cases a model gets when someone publishes an idea (`server/brain.ts`). Three model calls still read it: the idea studio of someone who may open the case, the check-in draft on the case itself and the agent of its project. Only someone who may open a case may comment on it or back it. A raise page's "Who sees it" goes with the case; the server turns the names into ids, and a name it cannot match is dropped.

A person's event on a case is taken only when they may open the case, managers included; otherwise the answer is the one for a case that does
not exist (`mayWrite` and `closedTo` in `features/cases/permissions.ts`). Five tasks come without the case itself: the review seat while the
review is pending; the review, triage and fallback roles that move a raise without a route to its desk; the desk a second look went to; the
person a step asks, for that step's answer; and whoever stopped a project, for sending its idea back.

A conversation about an idea between two people (`case.commented` with `withUserId`) goes to its writer and to the person it
names, whoever else may open the idea; the mark of how far someone has read it goes to that reader only. Neither leaves through
`GET /api/[company]/events`. The rule is `mayReceive` in `features/cases/between-two.ts`. A step's own chat (`stepId`) goes to
everyone who may open the idea.

A project draft is for the people on it (`mayReadDraft` in `features/projects/views.ts`). Everybody else who may open its idea learns who
leads it and when it should start. A draft stopped before it started stays that way (Kevin, 26 Dec 2026): others learn that it was stopped, the
raiser also why, and whoever stopped it keeps reading it.

## Handles: whose id a browser gets

Someone may open an idea and still not learn who raised it under a handle (Kevin, 26 Dec 2026). The database and the server keep the
real user ids; when a log and a seed leave for a browser, `veilFor` (`apps/app/src/server/veil.ts`, the rules in
`features/cases/veil/`) replaces the ids of people who stand there under a handle:

- **The label beside an id decides.** Beside `Anonymous #…` the id becomes `anon_…`, an HMAC of company, idea and user with `AUTH_SECRET`:
  the same on every reload, another one on every idea, for the raiser and for everybody who comments under a handle. Beside a real name
  the id stays. The viewer's own id is never replaced. An id somebody wrote about a colleague without a label goes out as they wrote it, and
  a real id sent beside a handle is refused: otherwise a guess, sent into the idea, would come back confirmed.
- **A project** shows each author under the id of the idea they raised, and anybody else under a handle by one id for the project. With
  several source ideas it therefore never says that two of them have the same raiser. Someone who joins the project by name is on its team
  with their own id; nothing in the data says that they are also its author.
- **An act that says itself who did it goes out by that person's name**, not under the handle: taking on a step in one's own name,
  answering an invitation, a step or an approval that names one, leading a project, the sponsor's help. A handle beside it would give
  away every idea that carries it. What anybody could have written keeps the handle. A new project event is put on one side in
  `NAMED_PROJECT_ACTS`; a test fails until it is.
- **Written to by name, one answers by name.** A private line keeps whether it went to the handle (`withHandle`, never sent out).
- **What a browser can no longer work out** it is told (`seed.viewerFacts`): which ideas without a choice are open to this viewer because
  the raiser works in their line, and whom the company's rules ask to approve where that depends on the raiser.

On the way back `namesPeople` turns such an id into the person's own before anything is checked or stored, for that idea only. An id from
another idea, a made-up one and an unknown person are refused alike ("No such person in this company"). The private reply on a Teams card
carries the id of its idea too.

What a colleague can still conclude: the handle is the same on all of a person's ideas; when something was written, from which department
and in which style; that whoever does the work of a desk under a handle probably holds it; a leader who may open an idea without a choice
knows the raiser works in their line. One way to be sure is left: the raiser may not approve their own idea, so whoever holds its desk can
ask one person after another for an approval and see who is refused (only people with a seat). Closing it means changing that right. Webhooks and
`GET /api/[company]/events` (integrations), company admin exports and the database keep the real ids.

## The keys

Each case has `accessKeys` (table `CaseView`, one row per case); each viewer has `viewerKeys`. A viewer may open a
case when the two share a key.

| Key | Opens the case for |
|---|---|
| `u:<userId>` | the raiser, invitees, project people, custom audience |
| `r:<roleId>` | holders of the desk's role, the escalation's role, the roles the raiser reports to (no choice) |
| `n:<unitId>` | holders of a role in a custom unit |
| `all` | everyone (`everyone`) |
| `m` | managers (no choice, or any choice but `private`) |

## The window

`loadLogFor(companyId, viewer)` (`apps/app/src/lib/db/viewer-log.ts`) ships the events of the cases the viewer may
open that are open, or whose last day is within the last 90 working days, at most the 500 newest by last day; plus the
events of the projects those cases opened or joined, every `idea.*` event and every event with no target. The window
applies to everyone, managers too. An older case the viewer may open is loaded on its page by the server action
`loadCaseLog(slug, caseId)`; one they may not open is a 404.

## Rebuilding the projections

`CaseView` rows follow every append, one writer per case at a time. A write that fails is tried again and then once a minute
(`lib/db/projections/refresh.ts`); once after a start and then daily every row is compared with the log
(`server/projection-repair.ts`). A company without any row gets them built before the first answer. After a release that changes the rule, an org change (seats, roles) or to give old
custom raises their audience by id, rebuild them all (apps/app, reads `.env.local` or the environment):

```bash
npx tsx prisma/rebuild-projections.ts
```

One line per company: `<slug>: <n> cases`. Safe to repeat. A company without rows gets the full log until the first
rebuild.

## Q1: the token-based events GET

`GET /api/[company]/events` (n8n and other tokens) returns the company's events, but none of a case whose raiser
chose who sees it (above) and none of a conversation between two people. A token is an integration
acting for the company, not a person. Phase API decides scopes such as private cases for v1.

## The proof

`apps/app/tests/e2e/db/visibility.spec.ts` (`VIS acceptance: …`) creates a demo-template company in sandbox stage,
fills it with 50,000 events (`fixtures/bulk-events.ts`, 5,000 cases of 10 events, deterministic), and signs in:

- as member M (one private and one shared case, plus another member's private case): every response of the layout and
  of `loadCaseLog` is recorded; no id or title of the other member's private case appears in them;
- as the route owner's leader and as the manager: the inbox and one case page reach `load` in under 1000 ms (Navigation
  Timing, after one warm-up visit).

Where the time went: the server reads are fast (`loadLogFor` 100 to 270 ms, `loadCaseFor` 20 ms, the reducer on the
shipped log under 15 ms). The browser was slow because `WorkspaceProvider`'s day formatter (`f`) walked the calendar and
built an `Intl.DateTimeFormat` on every call, thousands of times per page. It now remembers each day it has formatted;
a case page went from about 7 s of script to under half a second.

## VIS gaps

Register rows of phase VIS (`docs/audit/gaps/`) and the task that answers each (D14):

| Row | Gap | Answered by |
|---|---|---|
| G-039 | Every browser gets the whole case log; visibility applied in the browser only | VIS-C1 (`loadLogFor`, `seedForViewer`, `loadCaseLog`) |
| G-040 | No read model and no paging; every page reduces the full log | VIS-B1 (`CaseView`, `projectCases`, `rebuildProjections`) |
| G-225 | The rate limiter counts in process memory | VIS-D1 (`RateCounter`, `hitShared`) |
| G-240 | No connection pooler between the app and Postgres | open: VIS-D1 sets `DATABASE_POOL_MAX` and the statement timeout, but a pooler service in `stack/` belongs to OPS/SEC |
