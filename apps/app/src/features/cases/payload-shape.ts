// The form of every field an event may carry, checked before an event is stored: a title that is a number passes the rules, which ask who and
// when, and then breaks every page that trims it. The types in events/<area>.ts are the source: a field missing here, or one with
// another form, does not compile. Allowed values and lengths stay with the rules (permissions.ts); an unknown field is ignored.
import { z } from "zod";
import type { EventPayload } from "./events";

/** The form without the values: a union of words is a text. */
type Form<T> = T extends string ? string : T extends number ? number : T extends boolean ? boolean
  : T extends readonly (infer I)[] ? readonly Form<I>[] : T extends object ? { [K in keyof T]: Form<T[K]> } : T;
type Shape = { [K in keyof Required<EventPayload>]: z.ZodType<Form<EventPayload[K]>> };

const text = z.string();
const num = z.number();
const flag = z.boolean();
const texts = z.array(text);
const optText = text.nullish();
const optNum = num.nullish();

const formField = z.looseObject({
  id: text, kind: text, label: text, required: flag, options: texts.optional(),
}) as unknown as z.ZodType<Form<NonNullable<EventPayload["fields"]>[number]>>;

const SHAPE: Shape = {
  // core
  title: text, routeId: optText, kind: text, reason: text, note: text, to: text, why: text, text, team: texts, by: num, projectId: text, lead: text,
  name: text, on: flag, stepId: text, dueDay: optNum, system: text, url: text, key: text, check: num, toRoleHolderId: optText,
  leadUserId: optText, userId: optText, toUserId: optText, lapse: flag, inviteId: text, askId: text,
  source: z.union([text, z.looseObject({ kind: text })]) as unknown as Shape["source"],
  // case
  body: text, assignee: text, fromDept: text, upside: text, answer: text, days: num, expected: text, outcome: text, outcomeNote: text,
  proposed: optText, chosen: text, affected: texts, attachments: num, rescore: flag, channel: text,
  proposal: z.looseObject({ routeId: text.nullable(), confidence: num, source: text, version: text, sameAs: optText, related: texts.optional() }),
  visibility: text, asName: flag, seenBy: texts, seenByUserIds: texts, seenByUnitIds: texts, invited: texts, missing: text, overall: num,
  next: text, open: texts, assigneeRoleHolderId: optText, invitedUserIds: texts, draft: flag, raiserNote: text, category: text, changeIf: text,
  withUserId: text, withHandle: flag, chat: text, upTo: text, sendVia: text, revisitDay: num, duplicateOf: text, thank: flag, back: flag, up: flag,
  keepsQuestion: flag, uphold: flag, follows: text, into: text, stepKind: text, stepAnswer: text, amountEur: optNum, endDay: num,
  // project
  op: text, itemId: text, done: flag, replyTo: optText, waitingOn: z.looseObject({ kind: text, userId: optText, name: optText }),
  metric: text, unit: text, value: num, better: text, none: flag, owner: text, before: optText, removed: flag,
  external: z.looseObject({ system: text, key: text, url: text.optional(), mode: text.optional() }),
  sync: z.looseObject({ state: text, op: text, why: text.optional() }).nullable(),
  impact: z.record(text, num), rule: text, amount: num, ownerUserId: optText, take: flag, lapsed: flag, version: num, goal: text, doneWhen: text,
  doneBy: num, brief: text, role: text, untilDay: num, checkInWeekday: num, week: num, coLead: flag, unassign: flag, originEventId: text,
  openSteps: z.array(z.looseObject({ stepId: text, end: text, why: text.optional() })), measureEventId: text, baselineEventId: text,
  pageId: text, toolId: text, toPageId: text, icon: text,
  tools: z.array(z.looseObject({ toolId: text, kind: text, title: text.optional(), content: text.optional() })),
  collapsed: flag, content: text, baseRev: num, mergeId: text, fromPageId: text, intoPageId: text, startDay: optNum, milestoneId: optText,
  shipped: flag, formId: text, formRev: num, requestId: text, intro: text, shared: flag, fields: z.array(formField), answers: z.record(text, text),
  step: z.union([num, z.looseObject({ stepId: text, text, column: text, ownerUserId: optText, dueDay: optNum, note: text.optional() })]),
  // agent
  suggestionKind: text, textId: text, ridesOn: text, refs: texts, suggestionId: text, edited: flag, toUserIds: texts, brainModel: text,
  brainVersion: text, aiDrafted: flag, runDay: num, projectsRun: num, suggestionsMade: num, subjectKey: text, inputMark: text,
  projectRuns: z.array(z.looseObject({ projectId: text, inputMark: text, outcome: text, suggestions: num })), followUpId: text,
  // approval
  auto: flag, eur: num, basis: text,
  approvals: z.array(z.looseObject({
    kind: text, roleId: text.optional(), councilId: text.optional(), userId: text.optional(), byHand: flag.optional(), coversUpToEur: optNum,
  })),
  supplement: flag, parallel: flag, resend: flag, runId: text, dueRev: num, decidingRoleId: optText, approvalAnswer: text, conditions: text,
  present: num, stepDueDay: num, nextStepDueDay: optNum, costEur: optNum, review: flag, reviewDueDay: num,
  // overload
  awayId: text, from: num, setBy: optText, roleId: text, level: num, perHolder: num, holders: num, seatId: text, takenBy: text,
};

const Known = z.object(SHAPE).partial();

/** Does every field this payload carries have the form its type says? */
export const wellFormed = (payload: unknown): payload is EventPayload => Known.safeParse(payload).success;
