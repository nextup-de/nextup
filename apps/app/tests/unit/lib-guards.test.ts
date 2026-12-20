import { describe, expect, it } from "vitest";
import { formText, formTrimmed } from "@/lib/utils/form";
import {
  asObjectLike, asRecord, isObjectLike, isRecord, isString, isText, recordOrNull, textOr, textOrNull, trimmedOr, trimmedOrNull, trimmedUpTo,
} from "@/lib/utils/guards";

// The shared homes of helpers that were copied file by file. Each case pins the behaviour the copies had, so a
// call site that moved here returns what it returned before.
describe("guards", () => {
  it("isRecord and friends refuse null and arrays", () => {
    expect(isRecord({ a: 1 })).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(recordOrNull([])).toBeNull();
    expect(asRecord("x")).toEqual({});
  });

  it("isObjectLike takes arrays too", () => {
    const list = [1];
    expect(isObjectLike(list)).toBe(true);
    expect(asObjectLike(list)).toBe(list);
    expect(asObjectLike(null)).toEqual({});
  });

  it("string readers", () => {
    expect(isString("")).toBe(true);
    expect(isText("")).toBe(false);
    expect(isText(" ")).toBe(true);
    expect(textOr(3)).toBe("");
    expect(textOr(3, "x")).toBe("x");
    expect(textOr(" a ")).toBe(" a ");
    expect(textOrNull("")).toBeNull();
    expect(textOrNull(" ")).toBe(" ");
    expect(trimmedOrNull("  ")).toBeNull();
    expect(trimmedOrNull(" a ")).toBe("a");
    expect(trimmedOr(" ", "f")).toBe("f");
    expect(trimmedUpTo("  abcdef ", 3)).toBe("abc");
    expect(trimmedUpTo(1, 3)).toBe("");
  });
});

describe("form", () => {
  it("reads a field as sent or trimmed; a file or a missing field is empty", () => {
    const f = new FormData();
    f.set("a", " x ");
    f.set("file", new Blob(["1"]), "f.txt");
    expect(formText(f, "a")).toBe(" x ");
    expect(formTrimmed(f, "a")).toBe("x");
    expect(formText(f, "file")).toBe("");
    expect(formTrimmed(f, "none")).toBe("");
  });
});
