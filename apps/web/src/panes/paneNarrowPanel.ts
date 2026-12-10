import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";

import {
  rightPanelHostRef,
  selectThreadRightPanelState,
  useRightPanelStore,
} from "../rightPanelStore";
import { isOnlyInNarrowPanes, setPanelCovers, useCoveringPanels } from "./panePanelViews";

type PanelStore = ReturnType<typeof useRightPanelStore.getState>;

/**
 * The store actions that show a surface after a user action. In a narrow pane the panel then covers
 * the chat. What an agent opens by itself passes (`openProactive`, `revealSurface`, an automatic
 * `openDevice`), and must not cover the chat.
 */
export const PANE_GUARDED_PANEL_ACTIONS = [
  "open",
  "openThread",
  "openLinkedThread",
  "openDevice",
  "openBrowser",
  "openFile",
  "openAttachment",
  "openPullRequest",
  "openIssue",
  "openTerminal",
  "openWorkflowRun",
  "show",
  "setMaximized",
  "toggleVisibility",
  "toggle",
] as const satisfies ReadonlyArray<keyof PanelStore>;

const panelKeyOf = (ref: ScopedThreadRef) => scopedThreadKey(rightPanelHostRef(ref));

function isStoredOpen(ref: ScopedThreadRef): boolean {
  const { byThreadKey } = useRightPanelStore.getState();
  return selectThreadRightPanelState(byThreadKey, rightPanelHostRef(ref)).isOpen;
}

/** True when the stored panel is open and the narrow pane shows its chat. */
function isHiddenOpen(ref: ScopedThreadRef): boolean {
  return (
    isOnlyInNarrowPanes(ref) &&
    isStoredOpen(ref) &&
    !useCoveringPanels.getState().threadKeys.has(panelKeyOf(ref))
  );
}

function coverOnOpen<Rest extends ReadonlyArray<unknown>>(
  action: (ref: ScopedThreadRef, ...rest: Rest) => void,
  passes: (...rest: Rest) => boolean = () => false,
): (ref: ScopedThreadRef, ...rest: Rest) => void {
  return (ref, ...rest) => {
    action(ref, ...rest);
    if (isOnlyInNarrowPanes(ref) && !passes(...rest) && isStoredOpen(ref)) {
      setPanelCovers(panelKeyOf(ref), true);
    }
  };
}

/** A panel that closed must not cover the chat when an agent opens it later. */
function uncoverClosedPanels({ byThreadKey }: Pick<PanelStore, "byThreadKey">): void {
  for (const threadKey of useCoveringPanels.getState().threadKeys) {
    if (byThreadKey[threadKey]?.isOpen !== true) setPanelCovers(threadKey, false);
  }
}

/**
 * Puts the rule for narrow panes in front of the panel store's opening actions. Every caller
 * reads an action from the store at call time, so no call site needs an edit. Returns the
 * function that puts the stock actions back.
 */
export function installPaneNarrowPanelGuard(): () => void {
  const stock = useRightPanelStore.getState();
  const open = coverOnOpen(stock.open);
  const show = coverOnOpen(stock.show);
  const toggle = coverOnOpen(stock.toggle);
  const toggleVisibility = coverOnOpen(stock.toggleVisibility);
  useRightPanelStore.setState({
    open,
    openThread: coverOnOpen(stock.openThread),
    openLinkedThread: coverOnOpen(stock.openLinkedThread),
    openDevice: coverOnOpen(stock.openDevice, (_target, automatic) => automatic === true),
    openBrowser: coverOnOpen(stock.openBrowser),
    openFile: coverOnOpen(stock.openFile),
    openAttachment: coverOnOpen(stock.openAttachment),
    openPullRequest: coverOnOpen(stock.openPullRequest),
    openIssue: coverOnOpen(stock.openIssue),
    openTerminal: coverOnOpen(stock.openTerminal),
    openWorkflowRun: coverOnOpen(stock.openWorkflowRun),
    show,
    // The way back to the chat that keeps the panel: the maximize key, and a command that runs
    // in the terminal drawer under the chat.
    setMaximized: (ref, maximized) => {
      stock.setMaximized(ref, maximized);
      if (!maximized && isOnlyInNarrowPanes(ref)) setPanelCovers(panelKeyOf(ref), false);
    },
    // The stored panel can be open where the user sees the chat. A toggle then shows it.
    toggleVisibility: (ref) => (isHiddenOpen(ref) ? show(ref) : toggleVisibility(ref)),
    toggle: (ref, kind) => (isHiddenOpen(ref) ? open(ref, kind) : toggle(ref, kind)),
  });
  uncoverClosedPanels(useRightPanelStore.getState());
  const unsubscribe = useRightPanelStore.subscribe(uncoverClosedPanels);
  return () => {
    unsubscribe();
    useRightPanelStore.setState(
      Object.fromEntries(PANE_GUARDED_PANEL_ACTIONS.map((name) => [name, stock[name]])),
    );
  };
}
