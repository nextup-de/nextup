// Reject with a thank-you in Explore (Kevin, 30 Nov 2026, nextup#1046): the no carries `thank`, the case keeps it, Explore's line shows the reason.
import { describe, expect, it } from "vitest";
import { meFor } from "@/features/auth/identity";
import type { EventPayload } from "@/features/cases/events";
import { latestActivity } from "@/features/cases/feed";
import { mayAppend, type Actor } from "@/features/cases/permissions";
import { ev, raised, SEATS, stateOf } from "@/features/projects/project-fixture";

const DAY = 20;
const REASON = "We move Line 3 to the new MES in spring; it takes the values once.";
const DESK: Actor = { role: "leader", name: "T. Vogel", handle: null, userId: "u_tv", me: meFor("u_tv", SEATS) };
const no = (extra: EventPayload = {}) => ev("case.decided", "T. Vogel", "c_a", { answer: "no", category: "not-now", reason: REASON, changeIf: "If spring slips", revisitDay: 40, ...extra }, 14);

describe("THANK on a reject", () => {
  it("the case keeps the thank-you; a plain no and a yes have none", () => {
    expect(stateOf([raised(), no({ thank: true })], DAY).cases.find((c) => c.id === "c_a")!.decided?.thanked).toBe(true);
    expect(stateOf([raised(), no()], DAY).cases.find((c) => c.id === "c_a")!.decided?.thanked).toBeUndefined();
  });

  it("Explore's latest line says thank you with the reason; a plain no stays a no", () => {
    const thanked = latestActivity("c_a", { events: [raised(), no({ thank: true })], day: DAY }, SEATS);
    expect([thanked?.kind, thanked?.text]).toEqual(["thanked", REASON]);
    expect(latestActivity("c_a", { events: [raised(), no()], day: DAY }, SEATS)?.kind).toBe("no");
  });

  it("the rights accept thank only as true", () => {
    const s = stateOf([raised()], DAY);
    const ask = (payload: EventPayload) => mayAppend(DESK, { type: "case.decided", target: "c_a", payload: { answer: "no", category: "not-now", reason: REASON, changeIf: "If spring slips", revisitDay: 40, ...payload } }, s);
    expect(ask({ thank: true }).ok).toBe(true);
    expect(ask({}).ok).toBe(true);
    expect(ask({ thank: false as unknown as true }).ok).toBe(false);
  });
});
