import { describe, expect, it } from "vite-plus/test";

import { contextUsedPercent } from "./MinimalComposer";

describe("contextUsedPercent", () => {
  it.each([
    [{ maxTokens: 1_000_000, usedPercentage: 6.04 }, 6],
    [{ maxTokens: 200_000, usedPercentage: 104 }, 100],
    // No limit is known, so the strip shows the token count.
    [{ maxTokens: null, usedPercentage: 12 }, null],
    [{ maxTokens: 0, usedPercentage: 12 }, null],
    [{ maxTokens: 200_000, usedPercentage: null }, null],
  ])("reads %o as %s", (usage, percent) => {
    expect(contextUsedPercent(usage)).toBe(percent);
  });
});
