// The rail beside the raise chat (components/ideas/raiseChatView.ts): the questions still open, until the idea is out.
import { expect, it } from "vitest";
import { railShown } from "@/components/ideas/raiseChatView";
import { openCount } from "@/features/ideas/raise";
import { scriptRail } from "@/features/ideas/demo-script";

it("says nothing is open once the idea is published, also when it went out with a question unanswered", () => {
  const gaps = scriptRail(3); // the demo publishes after two answers: one of its three questions is still open
  expect(openCount(railShown(gaps, null, false))).toBe(1);
  expect(railShown(gaps, null, true)).toEqual([]);
});

it("shows the question asked out of turn as the one being asked", () => {
  const gaps = scriptRail(1);
  expect(railShown(gaps, gaps[2], false).map((g) => g.status)).toEqual(["open", "open", "active"]);
});
