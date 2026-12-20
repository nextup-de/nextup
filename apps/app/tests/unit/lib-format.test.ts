import { describe, expect, it } from "vitest";
import { faceInitials, ini, isHandle, nameInitials, percentOf } from "@/lib/utils/format";

// People and numbers as the copies in components and features showed them, now from one place.
describe("format", () => {
  it("isHandle tells an anonymous handle from a name", () => {
    expect(isHandle("Anonymous #12")).toBe(true);
    expect(isHandle("Anna Berg")).toBe(false);
  });

  it("nameInitials takes the first letters of the first two words, upper case", () => {
    expect(nameInitials("anna v. berg")).toBe("AV");
    expect(nameInitials("T.Vogel")).toBe("TV");
    expect(nameInitials("")).toBe("");
  });

  it("faceInitials shows ? for a handle", () => {
    expect(faceInitials("Anonymous #3")).toBe("?");
    expect(faceInitials("Sam Ito")).toBe("SI");
  });

  it("ini keeps its own rule (spaces only, no upper case)", () => {
    expect(ini("T. Vogel")).toBe("TV");
    expect(ini("Anonymous #1")).toBe("?");
    expect(ini("—")).toBe("?");
  });

  it("percentOf rounds to a whole percent and has no value without a whole", () => {
    expect(percentOf(1, 3)).toBe(33);
    expect(percentOf(2, 0)).toBeNull();
  });
});
