import { describe, it, expect } from "vitest";
import { viWord, viDelete, viNextWordStart, viWordEnd, writable } from "@/helpers/terminals/viTerminal/vi-utils";

describe("viDelete", () => {
  it("deletes a range left-to-right", () => {
    const [result, pos] = viDelete("hello world", 5, 11);
    expect(result).toBe("hello");
    expect(pos).toBe(5);
  });

  it("deletes a range right-to-left (swaps positions)", () => {
    const [result, pos] = viDelete("hello world", 11, 5);
    expect(result).toBe("hello");
    expect(pos).toBe(5);
  });

  it("deletes a single character", () => {
    const [result] = viDelete("abc", 1, 2);
    expect(result).toBe("ac");
  });

  it("returns empty string when deleting entire content", () => {
    const [result] = viDelete("abc", 0, 3);
    expect(result).toBe("");
  });

  it("is a no-op when initPos equals endPos", () => {
    const [result] = viDelete("abc", 2, 2);
    expect(result).toBe("abc");
  });
});

describe("viWord", () => {
  it("moves forward one word", () => {
    // "hello world" — from 0 forward 1 word should land at end of "hello"
    const pos = viWord("hello world", 0, 1);
    expect(pos).toBe(4);
  });

  it("moves backward one word", () => {
    const pos = viWord("hello world", 10, -1);
    expect(pos).toBe(6);
  });

  it("clamps to 0 when moving before start", () => {
    const pos = viWord("hello", 0, -1);
    expect(pos).toBeGreaterThanOrEqual(0);
  });

  it("clamps to last index when moving past end", () => {
    const str = "hello";
    const pos = viWord(str, str.length - 1, 10);
    expect(pos).toBeLessThan(str.length);
  });
});

describe("writable", () => {
  it("accepts letters", () => {
    expect(writable("a")).toBe(true);
    expect(writable("Z")).toBe(true);
  });

  it("accepts digits", () => {
    expect(writable("5")).toBe(true);
  });

  it("accepts spaces", () => {
    expect(writable(" ")).toBe(true);
  });

  it("accepts punctuation", () => {
    expect(writable("-")).toBe(true);
    expect(writable(".")).toBe(true);
  });

  it("accepts Persian letters, digits, punctuation and the zero-width non-joiner", () => {
    for (const ch of [..."سلامچگپژکیآءئ", "\u064e", ..."۰۹،؛؟«»", "\u200c"]) {
      expect(writable(ch), ch).toBe(true);
    }
  });

  it("still rejects control and invisible characters", () => {
    for (const ch of ["\n", "\t", "\u200b", "\u0000"]) expect(writable(ch)).toBe(false);
  });

  it("accepts the characters a question or a command needs", () => {
    for (const ch of ["?", "#", "|", "[", "]"]) expect(writable(ch)).toBe(true);
  });

  it("rejects multi-character strings", () => {
    expect(writable("ab")).toBe(false);
  });

  it("rejects control keys", () => {
    expect(writable("Enter")).toBe(false);
    expect(writable("Escape")).toBe(false);
    expect(writable("Backspace")).toBe(false);
  });
});

describe("viNextWordStart", () => {
  it.each([
    ["foo bar baz", 0, 1, 4], // from a word to the next one
    ["foo bar baz", 5, 1, 8], // from inside a word
    ["foo   bar", 3, 1, 6], // from a space
    ["foo bar baz", 0, 2, 8], // with a count
    ["foo bar", 4, 1, 7], // last word: the end of the line
    ["foo bar  ", 4, 1, 9], // last word with trailing spaces
    ["foo bar", 0, 5, 7], // a count past the last word
    ["", 0, 1, 0],
  ])("%j from %i, %i times -> %i", (str, index, cnt, want) => {
    expect(viNextWordStart(str, index, cnt)).toBe(want);
  });
});

describe("viWordEnd", () => {
  it.each([
    ["foo bar baz", 4, 1, 7], // the current word only
    ["foo bar baz", 5, 1, 7], // from inside it
    ["foo bar baz", 0, 2, 7], // with a count: through the second word
    ["foo bar", 4, 3, 7], // a count past the last word
  ])("%j from %i, %i times -> %i", (str, index, cnt, want) => {
    expect(viWordEnd(str, index, cnt)).toBe(want);
  });
});
