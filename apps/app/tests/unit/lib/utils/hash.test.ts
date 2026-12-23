import { expect, it } from "vitest";
import { cyrb53, fnv1a, hash36 } from "@/lib/utils/hash";

// Stored event ids and the raise page's fingerprints are made of it: the same text must give the same number for ever.
it("cyrb53 keeps its values", () => {
  const hex = (text: string) => cyrb53(text).toString(16).padStart(14, "0");
  expect(hex("")).toBe("0bdcb81aee8d83");
  expect(hex("Free water Thirst slows people down.")).toBe("0f843db674684f");
  expect(hex("Größe 5 → 6")).toBe("1f9300b896139d");
});

it("fnv1a gives the published 32-bit values, and hash36 is the same number in base 36", () => {
  expect(fnv1a("")).toBe(0x811c9dc5);
  expect(fnv1a("a")).toBe(0xe40c292c);
  expect(fnv1a("foobar")).toBe(0xbf9cf968);
  expect(hash36("foobar")).toBe((0xbf9cf968).toString(36));
});
