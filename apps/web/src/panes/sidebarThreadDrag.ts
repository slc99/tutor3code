import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { AnyRouter } from "@tanstack/react-router";
import type { ScopedThreadRef } from "@t3tools/contracts";

import { focusPane, readPaneAreaSize } from "./paneActions";
import { showDropRefusal } from "./paneBrowserActions";
import { dropRefusal, placeLeaf } from "./paneBrowserLayout";
import { moveChatPane } from "./paneChatDrag";
import {
  beginPaneDrag,
  cancelPaneDrag,
  endPaneDrag,
  hidePaneDragZones,
  movePaneDrag,
} from "./paneDrag";
import { requestPaneFocusRestore } from "./paneFocusMemory";
import { usePaneStore } from "./paneStore";
import { createChatLeaf, isBrowserLeaf, listLeaves } from "./paneTree";

/*
 * A thread dragged out of the sidebar. Stock already lets it out of the list to drop on an input
 * box, which attaches the thread as context. Over the panes it now also shows the pane drop zones,
 * and a drop on a zone opens the thread as a pane there. Over an input box the zones hide, so the
 * stock drop keeps working.
 */

// The stock input boxes that take a dropped thread (`threadContextDrag.ts`).
const CONTEXT_DROP_SELECTOR = "[data-thread-context-drop]";

let draggedKey: string | null = null;

function overContextDrop(point: { x: number; y: number }): boolean {
  return document.elementFromPoint(point.x, point.y)?.closest(CONTEXT_DROP_SELECTOR) != null;
}

/** The pointer moved outside the thread list with a thread in hand. */
export function moveSidebarThreadDrag(
  threadRef: ScopedThreadRef | null,
  point: { x: number; y: number },
): void {
  if (threadRef === null) return;
  const key = scopedThreadKey(threadRef);
  if (draggedKey !== key) {
    beginPaneDrag({ kind: "thread" }, point);
    draggedKey = key;
  }
  if (overContextDrop(point)) hidePaneDragZones();
  else movePaneDrag(point);
}

/** The drag went back into the list, or ended. */
export function endSidebarThreadDrag(): void {
  if (draggedKey === null) return;
  draggedKey = null;
  cancelPaneDrag();
}

/**
 * The release outside the list, after the stock input boxes declined it. A thread that a pane
 * already shows moves that pane; another one opens in a new pane. False when nothing dropped.
 */
export function dropSidebarThread(
  router: AnyRouter,
  threadRef: ScopedThreadRef | null,
  point: { x: number; y: number },
): boolean {
  if (threadRef === null || draggedKey === null) return false;
  if (overContextDrop(point)) {
    endSidebarThreadDrag();
    return false;
  }
  draggedKey = null;
  const drop = endPaneDrag();
  if (drop === null) return false;
  const { layout } = usePaneStore.getState();
  const key = scopedThreadKey(threadRef);
  const shown = layout.tabs
    .flatMap((tab) => listLeaves(tab.root))
    .find(
      (leaf) =>
        !isBrowserLeaf(leaf) &&
        leaf.target?.kind === "server" &&
        scopedThreadKey(leaf.target.threadRef) === key,
    );
  if (shown !== undefined) return moveChatPane(router, shown.id, drop);
  const refusal = dropRefusal(layout, drop, readPaneAreaSize());
  if (refusal !== null) {
    showDropRefusal(refusal, drop, "Can't open the thread there");
    return false;
  }
  const leaf = createChatLeaf({ kind: "server", threadRef });
  const next = placeLeaf(layout, leaf, drop);
  if (next === null) return false;
  usePaneStore.getState().replaceLayout(next);
  requestPaneFocusRestore(leaf.id);
  focusPane(router, leaf.id);
  return true;
}
