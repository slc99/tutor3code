import type { ScopedThreadRef } from "@t3tools/contracts";
import { useRouter } from "@tanstack/react-router";
import { use, type MouseEvent } from "react";

import { contextMenuSourceOf } from "../contextMenuSource";
import { readLocalApi } from "../localApi";
import { openThreadBesidePane } from "./besidePane";
import { openThreadInNewTab } from "./paneActions";
import { PaneCellContext } from "./paneContext";

/**
 * The context menu of a link to a thread in a pane: "Open in new pane" opens the thread beside
 * the pane (as a click on a subagent does), "Open in new tab" in a new tab. Either one takes the
 * focus. Undefined outside a pane, where the link keeps its stock menu.
 */
export function useThreadLinkMenu(
  threadRef: ScopedThreadRef,
): ((event: MouseEvent) => void) | undefined {
  const router = useRouter();
  const cell = use(PaneCellContext);
  if (cell === null) return undefined;
  return (event) => {
    const api = readLocalApi();
    if (!api) return;
    event.preventDefault();
    event.stopPropagation();
    const items = [
      { id: "pane", label: "Open in new pane" },
      { id: "tab", label: "Open in new tab" },
    ] as const;
    void api.contextMenu
      .show(items, { x: event.clientX, y: event.clientY }, contextMenuSourceOf(event))
      .then(
        (clicked) => {
          if (clicked === "pane")
            openThreadBesidePane(router, threadRef, cell.paneId, cell.threadRef);
          if (clicked === "tab") openThreadInNewTab(router, threadRef);
        },
        () => undefined,
      );
  };
}
