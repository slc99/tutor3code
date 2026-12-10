import { DEFAULT_RESOLVED_KEYBINDINGS } from "@t3tools/shared/keybindings";
import { describe, expect, it } from "vite-plus/test";

import { withPaneKeybindings } from "./paneKeybindings";
import { PREVIEW_FORWARDED_PANE_COMMANDS, previewForwardedPaneShortcuts } from "./previewPaneKeys";

describe("previewForwardedPaneShortcuts", () => {
  const keybindings = withPaneKeybindings(DEFAULT_RESOLVED_KEYBINDINGS);

  const forwarded = (multiPane: boolean, multiTab: boolean) =>
    previewForwardedPaneShortcuts(keybindings, { multiPane, multiTab });

  it("forwards no key with one pane, so the browser page keeps them", () => {
    expect(forwarded(false, false)).toEqual([]);
  });

  it("forwards the default key of each switch command with 2+ panes and 2+ tabs, and no other", () => {
    expect(new Set(forwarded(true, true).map((rule) => rule.command))).toEqual(
      new Set(PREVIEW_FORWARDED_PANE_COMMANDS),
    );
  });

  it("gives Ctrl+Tab to the panes of a split tab, and to the tabs in a tab of one pane", () => {
    const ctrlTab = (multiPane: boolean, multiTab: boolean) =>
      forwarded(multiPane, multiTab)
        .filter(({ shortcut }) => shortcut.key === "tab" && shortcut.ctrlKey && !shortcut.shiftKey)
        .map((rule) => rule.command);
    expect(ctrlTab(true, true)).toEqual(["layout.nextPane"]);
    expect(ctrlTab(false, true)).toEqual(["layout.nextTab"]);
  });
});
