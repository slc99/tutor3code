import { describe, expect, it } from "vite-plus/test";

import {
  completedPassageRefs,
  passageIndex,
  passageLetter,
  passageRefAtCursor,
} from "./passageRefs";

describe("passage letters", () => {
  it("runs a..z, then aa", () => {
    expect([0, 1, 25, 26, 27, 701, 702].map(passageLetter)).toEqual([
      "a",
      "b",
      "z",
      "aa",
      "ab",
      "zz",
      "aaa",
    ]);
    for (const index of [0, 25, 26, 701, 702, 5000]) {
      expect(passageIndex(passageLetter(index))).toBe(index);
    }
  });
});

describe("passage references", () => {
  it("reads a finished reference: number, letters, range, latest reply, whole reply", () => {
    expect(completedPassageRefs("!12b I think !12.1c-e and !d\n!7 ")).toEqual([
      { start: 0, end: 4, message: "12", first: "b", last: "b" },
      { start: 13, end: 21, message: "12.1", first: "c", last: "e" },
      { start: 26, end: 28, message: null, first: "d", last: "d" },
      { start: 29, end: 31, message: "7", first: null, last: null },
    ]);
  });

  it("needs a space or line break after it, and a space or the start before it", () => {
    expect(completedPassageRefs("!12b")).toEqual([]);
    expect(completedPassageRefs("x!12b y")).toEqual([]);
    expect(completedPassageRefs("2!3 ")).toEqual([]);
    expect(completedPassageRefs("! alone ")).toEqual([]);
  });

  it("finds the reference that ends at the caret", () => {
    expect(passageRefAtCursor("see !12b", 8)).toMatchObject({ message: "12", first: "b" });
    expect(passageRefAtCursor("see !12b", 7)).toMatchObject({ message: "12", first: null });
    expect(passageRefAtCursor("see !12b now", 12)).toBeNull();
  });
});
