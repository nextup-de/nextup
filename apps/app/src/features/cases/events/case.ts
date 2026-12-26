// The case area's events: every case.* type, the app list of them, and the payload fields
// only case events carry. The reasoned no and the raiser's view write here; the composer (../events.ts) is closed. A field that more than one
// file uses (why, to, text, note, title, ...) lives in CorePayload in ../events.ts. Types only come from the composer.
import type { NoCategory } from "../no";
import type { StepAnswer, StepKind } from "../steps";
import type { RouteProposal, Visibility } from "../events";

/** The case.* types the app may append, in the order of APP_EVENT_TYPES. case.unanswered, case.building and case.shipped are not here: see CaseAreaEventType. */
export const CASE_EVENT_TYPES = [
  "case.raised", "case.read", "case.decided", "case.handed", "case.asked", "case.answered", "case.override",
  "case.affected", "case.unaffected", "case.commented", "case.discussion", "case.invited", "case.revised",
  "case.checkin", "case.withdrawn", "case.reopened", "case.appealed", "case.appeal.decided", "case.invite.declined", "case.merged", "case.linked",
  "case.step.added", "case.step.answered", "case.step.reminded", "case.step.removed",
  "case.followed", "case.unfollowed", "case.chat.seen",
] as const;

/** Every case.* type, with the fields it carries; the app list above plus the internal case.unanswered (the clock's) and case.folder (the folder job's) and the seed-only case.building and case.shipped. */
export type CaseAreaEventType =
  | "case.raised" // { title, body, routeId, assignee, assigneeRoleHolderId?, fromDept, kind?, reason?, upside?, affected?, attachments?, proposal?, visibility?, seenBy?, follows? }  follows: the case this one follows up; proposal.sameAs / proposal.related: the cases the raise looked like
  | "case.read" // -
  | "case.decided" // yes: { answer: 'yes', note?, projectId?, lead?, leadUserId?, title?, draft?, raiserNote? }  a yes with projectId opens (or joins) that project; draft: true opens it as a draft. no: { answer: 'no', category, reason, changeIf?, revisitDay?, duplicateOf?, thank? }; an old no carries the picked id in `reason` and the text in `note`
  | "case.discussion" // { invited, invitedUserIds?, missing }  "Discuss first": round 1 starts (docs/plans/2026-10-15_idea-to-project.md)
  | "case.invited" // { invited, invitedUserIds? }  more people asked for their view
  | "case.revised" // { body, title?, overall? }  the raiser's next version; the reducer numbers it
  | "case.checkin" // { next: 'round'|'decide', open, note }  ends a round
  | "case.handed" // { to, toRoleHolderId?, why?, back?, up?, routeId?, dueDay?, keepsQuestion? }  a pass; back: Not mine, to the seat it came from; up: Send up, to the seat above; routeId: the route moves with it; dueDay: the new desk's answer date floor; keepsQuestion: an open question stays
  | "case.asked" // { text }
  | "case.answered" // { text }
  | "case.withdrawn" // { note? }  the raiser takes back an idea nobody decided yet: archived, no decision
  | "case.reopened" // { why: 'revisit'|'stopped'|'resent', dueDay?, toRoleHolderId? }  the case is open on a desk again. revisit: only the clock writes it, on the revisit day of a no. stopped: written when a stopped project's idea goes back. resent: the raiser sends a rejected idea again for a new judgement (30 Nov 2026); its earlier steps stay as history. A second look that is not upheld reopens the case through case.appeal.decided, not through this event
  | "case.appealed" // { text, toRoleHolderId? }  the raiser asks for a second look at a no, once per case; the server sets the desk (toRoleHolderId)
  | "case.appeal.decided" // { uphold, reason }  the second look's answer: uphold true keeps the no, final; uphold false reopens the case
  | "case.invite.declined" // { why? }  an invited person says the discussion is not for them: off the list, no view item
  | "case.merged" // { into, note? }  the desk closes this undecided case as a duplicate of `into`: status merged, no unmerge. Both raisers hear it (Kevin, 30 Nov 2026, nextup#1046: Paper "Notifications · from idea to project")
  | "case.linked" // { to }  the desk marks this case and `to` (the other case's id) as related: both stay as they are, no unlink
  | "case.folder" // { system: 'sharepoint', url }  the idea's own SharePoint folder; internal: only the folder job appends it, as actor system:files (server/files/auto-folder.ts)
  | "case.unanswered" // {}  the raiser did not answer in time: the case is open on the desk again. internal: only the scheduler appends it, as actor system:clock (features/clock/due.ts)
  | "case.building" // { days, expected? }            (seed history)
  | "case.shipped" // { outcome, outcomeNote }        (seed history)
  | "case.override" // { proposed, chosen }  (route ids)
  | "case.affected" // { why? }  the actor says the problem hits them too - a lead says why (read from the log by selectors; the reducer ignores it)
  | "case.unaffected" // - withdraws that
  | "case.commented" // { text, rescore?, stepId? }  rescore: the text is new information and corrects the score; stepId: said in that step's own chat
  // The steps before the desk's yes (Kevin, 30 Nov 2026, nextup#1046; features/cases/steps.ts). stepId = the case.step.added event's id.
  | "case.step.added" // { stepKind, title?, to?, toUserId?, amountEur?, endDay? }  the desk asks for something before it decides; approval: yes/no with an optional amount (at most 3); ask: the raiser (stamped by the server); trial: name, person, end day; own: the desk's own
  | "case.followed" // {}  the actor follows the idea: it shows under Following in their Inbox until it is decided (Kevin, 1 Dec 2026). Read from the log, never reduced
  | "case.unfollowed" // {}  the actor stops following it
  | "case.chat.seen" // { chat, upTo }  the actor has read one of the idea's conversations up to that line (Kevin, 4 Dec 2026): the unread counts in Chats. Read from the log, never reduced
  | "case.step.answered" // { stepId, stepAnswer, text? }  the step's person answers: an approval yes or no (it may change its answer until the idea is decided), any other kind done; a trial's text is its one-line result
  | "case.step.reminded" // { stepId }  someone reminds the step's person by hand, or the clock after STEP_REMIND_DAYS
  | "case.step.removed"; // { stepId }  the desk takes a step off; an approval that said no stays (nobody overrules it)

// Compile-time: every app type is a member of the area's union.
const _appTypesAreMembers: readonly CaseAreaEventType[] = CASE_EVENT_TYPES;
void _appTypesAreMembers;

/** What a raise looked like: the route it proposed, and the cases it looked like. RouteProposal in ../events.ts stays as it is. */
export type CaseProposal = RouteProposal & { sameAs?: string | null; related?: string[] };

/** The line to the raiser (`raiserNote` of a yes) is one short line (the rules refuse more). */
export const RAISER_NOTE_MAX = 300;

/** A person by user id, with the label that rides along on the event. */
export type AcceptPerson = { userId: string | null; name: string };

/** The EventPayload fields only case events carry. */
export type CaseAreaPayload = {
  body?: string; assignee?: string; fromDept?: string; upside?: string; // case.raised, case.revised (body)
  answer?: "yes" | "no"; // case.decided
  days?: number; expected?: string; // case.building (seed history)
  outcome?: string; outcomeNote?: string; // case.shipped (seed history)
  proposed?: string | null; chosen?: string; // case.override (route ids)
  affected?: string[]; // names the raiser says are hit by the problem too
  attachments?: number; // screenshots attached when raised (the files stay in the browser; only the count is a fact)
  rescore?: boolean; // on case.commented: the comment is new information, the score is re-evaluated with it
  channel?: "mail" | "teams"; // on case.commented by system:mail: what carried the raise notice (none on notes before 9 Nov: mail)
  proposal?: CaseProposal; // on case.raised
  visibility?: Visibility; // on case.raised
  asName?: boolean; // on case.raised: a member posted it by name instead of their handle; the server keeps it only when it took effect
  seenBy?: string[]; // on case.raised with visibility "custom": people and department names (shown, never compared)
  seenByUserIds?: string[]; // on case.raised with visibility "custom": the picked people by user id
  seenByUnitIds?: string[]; // on case.raised with visibility "custom": the picked departments by org unit id
  // The discussion stage
  invited?: string[]; // case.discussion, case.invited: names
  missing?: string; // case.discussion: what is still missing, in the desk holder's words
  overall?: number; // case.revised: the benchmark score of the new version, 0-100
  next?: "round" | "decide"; // case.checkin
  open?: string[]; // case.checkin: the points still open (dial names or short notes)
  // Ids next to the labels above
  assigneeRoleHolderId?: string | null; // case.raised: the seat it lands on
  invitedUserIds?: string[]; // case.discussion, case.invited
  // The project draft: a yes that opens a project is a case event
  draft?: boolean; // case.decided yes: opens a draft
  raiserNote?: string; // case.decided yes: one line to the raiser
  // The reasoned no
  category?: NoCategory; // case.decided no: why not; reason is the text
  changeIf?: string; // case.decided no: what would make it a yes, up to 400 characters
  withUserId?: string; // case.commented: a conversation about the idea with this person (Kevin, 1 Dec 2026), not a comment for everyone
  withHandle?: boolean; // case.commented with withUserId, case.chat.seen: about their handle, not their name; the server stamps it and never sends it out
  chat?: string; // case.chat.seen: which conversation - "desk", "step:<step id>" or "with:<user id>"
  upTo?: string; // case.chat.seen: the id of the last line the actor has read in it
  sendVia?: "teams" | "mail"; // case.commented, case.answered: the writer also sent it to the other person this way (Paper "Messages · interactions" 3-4); absent: only in NextUp
  revisitDay?: number; // case.decided no: the working day it comes back (not-now: required)
  duplicateOf?: string; // case.decided no, category duplicate: the case or project it is a duplicate of
  thank?: true; // case.decided no: thank the raiser in Explore, with the reason (Kevin, 30 Nov 2026, nextup#1046)
  back?: boolean; // case.handed: Not mine, back to the seat it came from
  up?: boolean; // case.handed: Send up, to the seat above
  keepsQuestion?: boolean; // case.handed: the open question stays open for the new holder
  uphold?: boolean; // case.appeal.decided: true keeps the no, false reopens the case
  // The raiser sees the whole way
  follows?: string; // case.raised: the id of the case this one follows up
  into?: string; // case.merged: the id of the case this one is closed into
  // The steps before the desk's yes (30 Nov 2026)
  stepKind?: StepKind; // case.step.added
  stepAnswer?: StepAnswer; // case.step.answered
  amountEur?: number | null; // case.step.added, kind approval: whole euros, 0-100000000; null or absent: no amount
  endDay?: number; // case.step.added, kind trial: the day it ends
};
