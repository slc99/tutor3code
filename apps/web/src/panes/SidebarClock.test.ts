import { describe, expect, it } from "vite-plus/test";

import { formatSidebarClock } from "./SidebarClock";

describe("formatSidebarClock", () => {
  it("shows Eastern time as the tmux bar does, in winter and in summer", () => {
    expect(formatSidebarClock(Date.parse("2026-12-08T21:05:59Z"))).toBe("4:05 PM");
    expect(formatSidebarClock(Date.parse("2026-07-08T04:30:00Z"))).toBe("12:30 AM");
  });
});
