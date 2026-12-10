import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import { selectThreadRightPanelState, useRightPanelStore } from "../rightPanelStore";
import { installPaneNarrowPanelGuard, PANE_GUARDED_PANEL_ACTIONS } from "./paneNarrowPanel";
import { isOnlyInNarrowPanes, trackPanePanelView, useCoveringPanels } from "./panePanelViews";

const threadOf = (id: string) =>
  scopeThreadRef(EnvironmentId.make("env-narrow"), ThreadId.make(id));
const panelOf = (ref: ReturnType<typeof threadOf>) =>
  selectThreadRightPanelState(useRightPanelStore.getState().byThreadKey, ref);

// The stock actions that do not open the panel after a user action. A new action of the stock
// store fails the test below, and then needs a place in one of the two lists.
const PASSED_PANEL_ACTIONS = [
  "requestMaximize",
  "consumeMaximizeRequest",
  "getUserActionRevision",
  "markUserAction",
  "openProactive",
  "setLinkedThreadTitle",
  "renameDevice",
  "navigateFolder",
  // v0.1.15: turns an open preview file tab into a kept tab, and opens nothing.
  "keepFile",
  "setPullRequestDetailTab",
  "settlePullRequestReveal",
  "splitTerminal",
  "activateTerminal",
  "closeTerminal",
  "activateSurface",
  "revealSurface",
  "closeSurface",
  "closeSurfaces",
  "closeOtherSurfaces",
  "closeSurfacesToRight",
  "closeAllSurfaces",
  "moveSurface",
  "moveSurfaces",
  "reconcileBrowserSurfaces",
  "reconcileFileSurfaces",
  "reconcileTerminalSurfaces",
  "close",
  "setThreadPanelOpen",
  "toggleThreadPanel",
  "removeThread",
];

it("every action of the right panel store is guarded or passed on purpose", () => {
  const actions = Object.entries(useRightPanelStore.getState()).flatMap(([name, value]) =>
    typeof value === "function" ? [name] : [],
  );
  expect(actions.toSorted()).toEqual(
    [...PANE_GUARDED_PANEL_ACTIONS, ...PASSED_PANEL_ACTIONS].toSorted(),
  );
});

it("a panel that the user opens in a narrow pane covers the chat until it closes", () => {
  const narrow = threadOf("narrow-only");
  const both = threadOf("narrow-and-wide");
  const hidden = threadOf("not-shown");
  const covers = (ref: ReturnType<typeof threadOf>) =>
    useCoveringPanels.getState().threadKeys.has(scopedThreadKey(ref));
  const panels = () => useRightPanelStore.getState();
  const stockOpenFile = panels().openFile;
  const untrackNarrow = trackPanePanelView(narrow, true);
  const untrackBoth = [trackPanePanelView(both, true), trackPanePanelView(both, false)];
  expect([narrow, both, hidden].map(isOnlyInNarrowPanes)).toEqual([true, false, false]);
  const uninstall = installPaneNarrowPanelGuard();

  // A subagent opens as a thread surface.
  panels().openThread(narrow, ThreadId.make("subagent"));
  expect(panelOf(narrow)).toMatchObject({ isOpen: true, activeSurfaceId: "thread:subagent" });
  expect(covers(narrow)).toBe(true);

  // The last surface closes the panel, and the chat shows.
  panels().closeSurface(narrow, "thread:subagent");
  expect(panelOf(narrow).isOpen).toBe(false);
  expect(covers(narrow)).toBe(false);

  // What an agent opens with no user action does not cover the chat.
  panels().openDevice(
    narrow,
    { hostId: "host-1", deviceId: "device-1", platform: "ios", name: "Phone" },
    true,
  );
  expect(panelOf(narrow).isOpen).toBe(true);
  expect(covers(narrow)).toBe(false);

  // The stored panel is open and hidden, so a toggle shows it, and the next one closes it.
  panels().toggleVisibility(narrow);
  expect([panelOf(narrow).isOpen, covers(narrow)]).toEqual([true, true]);
  panels().toggleVisibility(narrow);
  expect([panelOf(narrow).isOpen, covers(narrow)]).toEqual([false, false]);
  panels().toggle(narrow, "diff");
  expect(covers(narrow)).toBe(true);
  // The way back to the chat that keeps the panel.
  panels().setMaximized(narrow, false);
  expect([panelOf(narrow).isOpen, covers(narrow)]).toEqual([true, false]);
  panels().toggle(narrow, "diff");
  expect([panelOf(narrow).isOpen, covers(narrow)]).toEqual([true, true]);

  // A thread that a wide pane also shows, and a thread that no pane shows, open as in stock.
  panels().openFile(both, "src/b.ts");
  panels().openFile(hidden, "src/c.ts");
  expect([both, hidden].map((ref) => panelOf(ref).isOpen)).toEqual([true, true]);
  expect([both, hidden].map(covers)).toEqual([false, false]);

  uninstall();
  expect(panels().openFile).toBe(stockOpenFile);
  for (const untrack of [untrackNarrow, ...untrackBoth]) untrack();
  expect(isOnlyInNarrowPanes(both)).toBe(false);
});
