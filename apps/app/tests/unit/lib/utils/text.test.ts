import { describe, expect, it } from "vitest";
import { cut, cutAtSentence, cutChars, ellipsize, ellipsizeAtWord, ellipsizeChars, ellipsizeTrimmed, wordsUpTo } from "@/lib/utils/text";

// The shared homes of helpers that were copied file by file. Each case pins the behaviour the copies had, so a
// call site that moved here returns what it returned before.
describe("text", () => {
  it("cut keeps the first max units and adds nothing", () => {
    expect(cut("abcdef", 3)).toBe("abc");
    expect(cut("abc", 3)).toBe("abc");
  });

  it("cutChars counts code points", () => {
    expect(cutChars("a😀b", 2)).toBe("a😀");
    expect(cut("a😀b", 2)).toBe("a\ud83d");
  });

  it("cutAtSentence stops at a sentence end past half, else at max, trimmed", () => {
    expect(cutAtSentence("One two. Three four five", 12)).toBe("One two.");
    expect(cutAtSentence("Hi. Three four five six", 12)).toBe("Hi. Three fo");
    expect(cutAtSentence("short", 12)).toBe("short");
  });

  it("ellipsize ends a cut with … within max", () => {
    expect(ellipsize("abcdef", 4)).toBe("abc…");
    expect(ellipsize("abcd", 4)).toBe("abcd");
    expect(ellipsize("ab cdef", 4)).toBe("ab …");
    expect(ellipsizeTrimmed("ab cdef", 4)).toBe("ab…");
    expect(ellipsizeChars("😀😀😀", 2)).toBe("😀…");
  });

  it("ellipsizeAtWord drops the word that did not fit, within max", () => {
    expect(ellipsizeAtWord("one two three", 10)).toBe("one two…");
    expect(ellipsizeAtWord("abcdefghij", 5)).toBe("abcd…");
    expect(ellipsizeAtWord("one", 10)).toBe("one");
  });

  it("wordsUpTo keeps the whole words of the first max, then … (max + 1 at most)", () => {
    expect(wordsUpTo("one two three", 8)).toBe("one two…");
    expect(wordsUpTo("abcdefghij", 5)).toBe("abcde…");
    expect(wordsUpTo("abcde", 5)).toBe("abcde");
  });
});
