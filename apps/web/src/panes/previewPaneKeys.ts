import type { PreviewForwardedShortcut, ResolvedKeybindingsConfig } from "@t3tools/contracts";

import { livePaneRules, sameShortcut, type PaneCommand } from "./paneKeybindings";
import { usePaneStore } from "./paneStore";
import { getActiveTab, leafCount } from "./paneTree";

// A focused browser page takes every key press, so the desktop app sends these back as menu
// actions, and only while there are panes or tabs to switch.
const FORWARDED_PANE_STEPS: ReadonlyArray<PaneCommand> = [
  "layout.nextPane",
  "layout.previousPane",
  "layout.toggleZoom",
];
export const PREVIEW_FORWARDED_PANE_COMMANDS: ReadonlyArray<PaneCommand> = [
  ...FORWARDED_PANE_STEPS,
  "layout.nextTab",
  "layout.previousTab",
  ...Array.from({ length: 9 }, (_, index) => `layout.tab.jump.${index + 1}` as PaneCommand),
];

const FORWARDED = new Set(PREVIEW_FORWARDED_PANE_COMMANDS);

export function isForwardedCommandActive(
  command: PaneCommand,
  shown: { readonly multiPane: boolean; readonly multiTab: boolean },
): boolean {
  return FORWARDED_PANE_STEPS.includes(command) ? shown.multiPane : shown.multiTab;
}

export function previewForwardedPaneShortcuts(
  keybindings: ResolvedKeybindingsConfig,
  shown: { readonly multiPane: boolean; readonly multiTab: boolean },
): ReadonlyArray<PreviewForwardedShortcut> {
  const rules = livePaneRules(keybindings).filter((rule) => {
    const command = rule.command as PaneCommand;
    return FORWARDED.has(command) && isForwardedCommandActive(command, shown);
  });
  // A pane key and a tab key can share a chord. The later rule wins, as in the app.
  return rules
    .filter(
      (rule, index) =>
        !rules.slice(index + 1).some((later) => sameShortcut(later.shortcut, rule.shortcut)),
    )
    .map(({ command, shortcut }) => ({ command, shortcut }));
}

/** The pane and tab keys that a focused browser page sends back to the app. */
export function usePreviewForwardedPaneShortcuts(
  keybindings: ResolvedKeybindingsConfig,
): ReadonlyArray<PreviewForwardedShortcut> {
  const multiTab = usePaneStore((state) => state.layout.tabs.length > 1);
  const multiPane = usePaneStore((state) => leafCount(getActiveTab(state.layout)) > 1);
  return previewForwardedPaneShortcuts(keybindings, { multiPane, multiTab });
}
