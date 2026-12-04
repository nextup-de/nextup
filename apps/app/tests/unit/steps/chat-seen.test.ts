// The unread counts in Chats come from the log (case.chat.seen; Kevin, 4 Dec 2026), not from one browser: how far a person read each conversation.
import { expect, it } from "vitest";
import { chatsSeen } from "@/features/cases/selectors";
import type { CaseEvent } from "@/features/cases/events";

const seen = (id: string, by: string, target: string, chat: string, upTo: string): CaseEvent =>
  ({ id, ts: Date.parse("2026-12-04T09:00:00Z"), day: 1, type: "case.chat.seen", actor: by, actorUserId: by, target, payload: { chat, upTo } }) as CaseEvent;

it("the last line each person read, per conversation of one idea", () => {
  const log = { events: [
    seen("s1", "u1", "c1", "desk", "e1"),
    seen("s2", "u1", "c1", "step:st1", "e4"),
    seen("s3", "u1", "c1", "desk", "e7"),
    seen("s4", "u2", "c1", "desk", "e9"),
    seen("s5", "u1", "c2", "desk", "e3"),
  ] };
  expect(chatsSeen(log, "c1", "u1")).toEqual({ desk: "e7", "step:st1": "e4" });
  expect(chatsSeen(log, "c1", "u2")).toEqual({ desk: "e9" });
  expect(chatsSeen(log, "c1", null)).toEqual({});
  expect(chatsSeen(log, "c3", "u1")).toEqual({});
});
