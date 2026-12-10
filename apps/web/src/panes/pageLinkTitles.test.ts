import { describe, expect, it } from "vite-plus/test";

import { withoutSteerNote, withSteerNote } from "./steerNote";
import { withPageLinkTitles, withPageTitleNote } from "./pageLinkTitles";

const PAGE = "https://beta.console.tutorintelligence.com/pages/awsbnc7izw";

describe("pageLinkTitles", () => {
  it("asks for the title of a linked page, and the bubble hides both notes", () => {
    const sent = withSteerNote(withPageTitleNote(`look at ${PAGE}`), true);
    expect(sent).toContain("pagesRead --arg pageId=<id>");
    expect(sent).toContain("Answer to:");
    expect(withoutSteerNote({ text: sent }).text).toBe(`look at ${PAGE}`);
  });

  it("adds no note without a bare page link, or to a slash command", () => {
    expect(withPageTitleNote("hello https://example.com/pages/abcdefgh")).toBe(
      "hello https://example.com/pages/abcdefgh",
    );
    expect(withPageTitleNote(`[Report](${PAGE})`)).toBe(`[Report](${PAGE})`);
    expect(withPageTitleNote(`/page ${PAGE}`)).toBe(`/page ${PAGE}`);
  });

  it("shows a known title on bare links only", () => {
    const titles = new Map([[PAGE, "Each-Pick [3D]"]]);
    expect(withPageLinkTitles(`see ${PAGE}?v=2\nand [x](${PAGE})`, titles)).toBe(
      `see [Each-Pick \\[3D\\]](${PAGE}?v=2)\nand [x](${PAGE})`,
    );
    expect(withPageLinkTitles(`see ${PAGE}`, new Map())).toBe(`see ${PAGE}`);
  });
});
