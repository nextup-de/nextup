import { expect, it } from "vitest";
import { cyrb53 } from "@/lib/utils/hash";

// Stored event ids and the raise page's fingerprints are made of it: the same text must give the same number for ever.
it("cyrb53 keeps its values", () => {
  const hex = (text: string) => cyrb53(text).toString(16).padStart(14, "0");
  expect(hex("")).toBe("0bdcb81aee8d83");
  expect(hex("Free water Thirst slows people down.")).toBe("0f843db674684f");
  expect(hex("Größe 5 → 6")).toBe("1f9300b896139d");
});
