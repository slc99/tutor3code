import type { ScopedThreadRef } from "@t3tools/contracts";
import { useRouter, type AnyRouter } from "@tanstack/react-router";
import { use } from "react";

import { useRightPanelStore } from "../rightPanelStore";
import { focusPane, readPaneAreaSize } from "./paneActions";
import { preferredSplitSides, type PaneDrop } from "./paneBrowserLayout";
import { PaneCellContext } from "./paneContext";
import { requestPaneFocusRestore } from "./paneFocusMemory";
import { createDraftResolver, threadKey } from "./paneRouteSync";
import { usePaneStore } from "./paneStore";
import { findTabOfLeaf, getActiveTab } from "./paneTree";
import { placeChatPane } from "./panelTabPane";
import { useReadoutSettingsStore } from "./readoutSettings";

const draftResolver = createDraftResolver();

/**
 * Opens `threadRef` in a new pane beside `paneId`, beside it when the pane is wide and under it
 * when not, and the new pane takes the focus. Where the tab already has a pane of the thread, no
 * pane is added and that pane takes the focus. With no room for one more pane, the thread opens as a tab of the right panel of
 * `panelRef` instead. False when neither is possible.
 */
export function openThreadBesidePane(
  router: AnyRouter,
  threadRef: ScopedThreadRef,
  paneId: string,
  panelRef: ScopedThreadRef | null,
): boolean {
  const { layout } = usePaneStore.getState();
  const tab = findTabOfLeaf(layout, paneId);
  if (tab === null) return false;
  const container = readPaneAreaSize();
  const keyOf = (key: Parameters<typeof threadKey>[0]) => threadKey(key, draftResolver);
  const mirror = useReadoutSettingsStore.getState().mirrorThreads;
  for (const side of preferredSplitSides(tab, paneId, container)) {
    const drop: PaneDrop = { kind: "pane", paneId, side };
    const placed = placeChatPane(
      layout,
      { kind: "server", threadRef },
      drop,
      keyOf,
      mirror,
      container,
    );
    if (placed === null || "refusal" in placed) continue;
    usePaneStore.getState().replaceLayout(placed.layout);
    const focusedPaneId = getActiveTab(placed.layout).focusedPaneId;
    requestPaneFocusRestore(focusedPaneId);
    focusPane(router, focusedPaneId);
    return true;
  }
  if (panelRef === null || panelRef.environmentId !== threadRef.environmentId) return false;
  useRightPanelStore.getState().openThread(panelRef, threadRef.threadId);
  return true;
}

/**
 * For a chat view: opens a thread beside the chat view's pane, as `openThreadBesidePane` does.
 * Outside a pane it opens nothing and gives false, so the stock open runs.
 */
export function useOpenBesidePane(): (
  threadRef: ScopedThreadRef,
  panelRef: ScopedThreadRef | null,
) => boolean {
  const router = useRouter();
  const cell = use(PaneCellContext);
  return (threadRef, panelRef) =>
    cell !== null && openThreadBesidePane(router, threadRef, cell.paneId, panelRef);
}
