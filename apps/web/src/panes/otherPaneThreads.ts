import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";

import { usePaneStore } from "./paneStore";
import { getActiveTab, listLeaves } from "./paneTree";
import { useReadoutSettingsStore } from "./readoutSettings";

function threadKeysOfOtherPanes(): ReadonlySet<string> {
  if (useReadoutSettingsStore.getState().mirrorThreads) return new Set();
  const { layout } = usePaneStore.getState();
  const { focusedPaneId } = getActiveTab(layout);
  return new Set(
    layout.tabs
      .flatMap((tab) => listLeaves(tab.root))
      .flatMap((leaf) =>
        leaf.id !== focusedPaneId && leaf.target?.kind === "server"
          ? [scopedThreadKey(leaf.target.threadRef)]
          : [],
      ),
  );
}

/**
 * The rows that the next and previous thread keys step through. A step to a thread that another
 * pane shows would take it out of that pane, so the keys pass over it.
 */
export function withoutOtherPaneRows(rowKeys: ReadonlyArray<string>): ReadonlyArray<string> {
  const others = threadKeysOfOtherPanes();
  return others.size === 0 ? rowKeys : rowKeys.filter((rowKey) => !others.has(rowKey));
}

/** The same for the thread that stock opens after the user settles or snoozes one. */
export function isInAnotherPane(threadRef: ScopedThreadRef): boolean {
  return threadKeysOfOtherPanes().has(scopedThreadKey(threadRef));
}
