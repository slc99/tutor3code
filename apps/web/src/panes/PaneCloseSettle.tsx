import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useEffect } from "react";

import { toastManager } from "../components/ui/toast";
import { useThreadActions } from "../hooks/useThreadActions";
import { readThreadShell } from "../state/entities";
import { findLeaf, getActiveTab, isBrowserLeaf, listLeaves, type PaneLayout } from "./paneTree";

let registeredSettle: ((threadRef: ScopedThreadRef) => void) | null = null;

/**
 * Settles the thread of a chat pane of the active tab that is about to close, unless a mirror
 * pane of any tab still shows it.
 */
export function settleThreadOfClosingPane(layout: PaneLayout, paneId: string): void {
  const leaf = findLeaf(getActiveTab(layout).root, paneId);
  if (leaf === null || isBrowserLeaf(leaf) || leaf.target?.kind !== "server") return;
  const threadRef = leaf.target.threadRef;
  const key = scopedThreadKey(threadRef);
  const shownElsewhere = layout.tabs.some((tab) =>
    listLeaves(tab.root).some(
      (other) =>
        other.id !== paneId &&
        !isBrowserLeaf(other) &&
        other.target?.kind === "server" &&
        scopedThreadKey(other.target.threadRef) === key,
    ),
  );
  if (shownElsewhere || readThreadShell(threadRef)?.settledOverride === "settled") return;
  if (registeredSettle === null) throw new Error("PaneCloseSettle is not mounted.");
  registeredSettle(threadRef);
}

/** Sets the settle action that closing a pane calls. Returns the call that removes it. */
export function registerPaneCloseSettle(settle: (threadRef: ScopedThreadRef) => void): () => void {
  registeredSettle = settle;
  return () => {
    if (registeredSettle === settle) registeredSettle = null;
  };
}

/** Lends the stock settle action, with its Undo notice, to the close of a pane. Renders nothing. */
export function PaneCloseSettle() {
  const { settleThread } = useThreadActions();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers the settle action in the module-level slot that closePane reads
  useEffect(
    () =>
      registerPaneCloseSettle((threadRef) => {
        void settleThread(threadRef).then((result) => {
          if (result._tag !== "Failure" || isAtomCommandInterrupted(result)) return;
          toastManager.add({
            type: "error",
            title: "Could not settle the thread of the closed pane",
            description: String(squashAtomCommandFailure(result)),
          });
        });
      }),
    [settleThread],
  );
  return null;
}
