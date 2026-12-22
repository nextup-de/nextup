// The line under a message also sent by Teams or mail (Paper "Messages · interactions" 6; Kevin, 4 Dec 2026): read from its outbox rows.
import { describe, expect, it } from "vitest";
import { deliveryKeyPrefix, deliveryOf, type DeliveryRow } from "@/features/notify/delivery";

const row = (channel: string, status: string, readAt: Date | null = null): DeliveryRow => ({ key: `loop:m1:u_ci${channel === "inapp" ? ":app" : ""}`, channel, status, readAt });

describe("MESSAGE delivery", () => {
  it("sending, sent, and read once its copy in NextUp was opened", () => {
    expect(deliveryOf([row("teams", "pending"), row("inapp", "sent")], "teams")).toEqual({ channel: "teams", state: "sending", read: false, retry: false });
    expect(deliveryOf([row("teams", "sent"), row("inapp", "sent")], "teams")).toEqual({ channel: "teams", state: "sent", read: false, retry: false });
    expect(deliveryOf([row("teams", "sent"), row("inapp", "sent", new Date())], "teams")?.read).toBe(true);
  });
  it("failed may be tried again; a row the company held back may not", () => {
    expect(deliveryOf([row("mail", "failed")], "mail")).toMatchObject({ state: "failed", retry: true });
    expect(deliveryOf([row("mail", "skipped")], "mail")).toMatchObject({ state: "failed", retry: false });
  });
  it("Teams that did not reach the person is read from the mail it became; nothing outside yet is no line", () => {
    expect(deliveryOf([row("mail", "sent"), row("inapp", "sent")], "teams")).toMatchObject({ channel: "mail", state: "sent" });
    expect(deliveryOf([row("inapp", "sent")], "mail")).toBeNull();
    expect(deliveryOf([row("teams", "sent")], "mail")).toBeNull();
  });
  it("the rows of one person's notice share a key prefix", () => {
    expect(["loop:m1:u_ci", "loop:m1:u_ci:mail", "loop:m1:u_ci:app"].every((k) => k.startsWith(deliveryKeyPrefix("m1", "u_ci")))).toBe(true);
  });
});
