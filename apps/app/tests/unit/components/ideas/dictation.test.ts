// The raise composer's dictation (components/ideas/useDictation.ts) and greeting (RaiseStart.tsx): the pure parts.
import { describe, expect, it } from "vitest";
import { joinHeard, problemOf } from "@/components/ideas/useDictation";
import { helloKey } from "@/components/ideas/RaiseStart";

describe("dictation", () => {
  it("a pause or our own stop is no problem; every error says what to do", () => {
    expect(problemOf("no-speech")).toBeNull();
    expect(problemOf("aborted")).toBeNull();
    expect(problemOf("not-allowed")).toBe("blocked");
    expect(problemOf("service-not-allowed")).toBe("blocked");
    expect(problemOf("audio-capture")).toBe("no-mic");
    expect(problemOf("network")).toBe("network");
    expect(problemOf("language-not-supported")).toBe("failed");
  });

  it("what was heard goes after the text on one space", () => {
    expect(joinHeard("", " hello ")).toBe("hello");
    expect(joinHeard("Line 3  ", "loses settings")).toBe("Line 3 loses settings");
    expect(joinHeard("Line 3", "  ")).toBe("Line 3");
  });
});

describe("greeting", () => {
  // Berlin is UTC+1 in December.
  const at = (utcHour: number) => new Date(Date.UTC(2026, 11, 5, utcHour, 30));
  it("follows the hour in Berlin", () => {
    expect(helloKey(at(3))).toBe("ideas.startHelloEvening"); // 04:30
    expect(helloKey(at(6))).toBe("ideas.startHelloMorning"); // 07:30
    expect(helloKey(at(12))).toBe("ideas.startHelloDay"); // 13:30
    expect(helloKey(at(19))).toBe("ideas.startHelloEvening"); // 20:30
  });
});
