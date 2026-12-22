import { expect, it } from "vitest";
import { intervalOf } from "@/lib/utils/interval";

it("takes a number of at least the minimum, else the fallback", () => {
  expect(intervalOf("2000", 60_000)).toBe(2000);
  expect(intervalOf("500", 60_000)).toBe(500);
  expect(intervalOf("499", 60_000)).toBe(60_000);
  expect(intervalOf("499", 60_000, 100)).toBe(499);
  for (const value of [undefined, "", "soon", "Infinity", "-1"]) expect(intervalOf(value, 60_000)).toBe(60_000);
});
