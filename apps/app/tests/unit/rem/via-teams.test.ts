// "via Teams" (Kevin, 4 Dec 2026): a message in an idea's conversation reaches Teams as a card with a Reply box, the reply goes back into the same
// conversation, and a line written from Teams says so in the app (the row's source becomes CaseEvent.via). Flat tests (REM D2).
import { expect, it } from "vitest";
import { conversationsOf } from "@/features/cases/conversations";
import { logFromRows, type EventRow } from "@/features/cases/persist";
import { loopCard, loopCardKind, NO_LOOP_RIGHTS, parseSubmit, type Card, type CardNode } from "@/features/teams/cards";

const base = { title: "Gauge for line 3", link: "https://acme.example/cases/c1", caseId: "c1", cardId: "msg1" };
const titles = (c: Card) => (c.actions ?? []).map((a) => String(a.title));
const shown = (c: Card) => JSON.stringify(c.body);
const row = (id: string, source: string | null, payload: Record<string, unknown>, actorUserId = "u1"): EventRow => ({
  id, seq: 1, day: 1, ts: new Date("2026-12-04T09:00:00Z"), type: "case.commented", actor: "A. Novak", actorUserId, targetId: "c1", payload, source,
});

it("a row written from Teams is via Teams; the app's rows are not", () => {
  expect(logFromRows([row("e1", "teams", { text: "hi" })], 1).events[0].via).toBe("teams");
  expect(logFromRows([row("e2", "app", { text: "hi" })], 1).events[0].via).toBeUndefined();
  expect(logFromRows([row("e3", null, { text: "hi" })], 1).events[0].via).toBeUndefined();
});

it("a conversation line keeps where it was written", () => {
  const log = logFromRows([row("e1", "teams", { text: "From Teams", withUserId: "u2" }), row("e2", "app", { text: "From the app", withUserId: "u1" }, "u2")], 1);
  const kase = { id: "c1", steps: undefined } as unknown as Parameters<typeof conversationsOf>[0];
  const [chat] = conversationsOf(kase, log, "u1", () => null);
  expect(chat.lines.map((l) => [l.text, l.via ?? "app"])).toEqual([["From Teams", "teams"], ["From the app", "app"]]);
});

it("a message notice is a card with Reply, only where the receiver may reply", () => {
  expect(loopCardKind("loop.case.commented")).toBe("message");
  const c = loopCard({ ...base, loop: "message", from: "A. Novak", reasonText: "Can you send the drawing?", replyTo: { withUserId: "u1" } }, { ...NO_LOOP_RIGHTS, message: true }, "en");
  expect(titles(c)).toEqual(["Reply", "Open in NextUp"]);
  expect(shown(c)).toContain("A. Novak wrote to you");
  expect(shown(c)).toContain("Can you send the drawing?");
  const form = (c.actions ?? [])[0].card as { actions: CardNode[] };
  expect(form.actions[0]).toMatchObject({ type: "Action.Submit", data: { kind: "message", caseId: "c1", cardId: "msg1", withUserId: "u1" } });
  expect(titles(loopCard({ ...base, loop: "message", from: "A. Novak", replyTo: { withUserId: "u1" } }, NO_LOOP_RIGHTS, "en"))).toEqual(["Open in NextUp"]);
  expect(titles(loopCard({ ...base, loop: "message", from: "A. Novak", replyTo: { stepId: "s1" } }, { ...NO_LOOP_RIGHTS, message: true }, "de"))).toEqual(["Antworten", "In NextUp öffnen"]);
});

it("a reply names exactly one conversation", () => {
  const ids = { kind: "message", caseId: "c1", cardId: "msg1" };
  expect(parseSubmit({ ...ids, text: " Sure ", withUserId: "u1" })).toEqual({ ...ids, text: "Sure", withUserId: "u1" });
  expect(parseSubmit({ ...ids, text: "Sure", stepId: "s1" })).toEqual({ ...ids, text: "Sure", stepId: "s1" });
  expect(parseSubmit({ ...ids, text: "Sure" })).toBeNull();
  expect(parseSubmit({ ...ids, text: "Sure", withUserId: "u1", stepId: "s1" })).toBeNull();
  expect(parseSubmit({ ...ids, text: "  ", withUserId: "u1" })).toBeNull();
  expect(parseSubmit({ ...ids, text: "Sure", withUserId: 7 })).toBeNull();
});
