import { parseScopedThreadKey } from "@t3tools/client-runtime/environment";
import type { AnyRouter } from "@tanstack/react-router";

import { DraftId } from "../composerDraftStore";
import { clickOpensNewTab, openThreadHere, openThreadInNewTab } from "./paneActions";

const DRAFT_ROW_PREFIX = "draft:";

/** Cmd+Option+1 to 9: the thread of a sidebar row moves to the focused pane. */
export function openSidebarRowHere(router: AnyRouter, rowKey: string | undefined): boolean {
  if (rowKey === undefined) return false;
  if (rowKey.startsWith(DRAFT_ROW_PREFIX)) {
    const draftId = DraftId.make(rowKey.slice(DRAFT_ROW_PREFIX.length));
    openThreadHere(router, { kind: "draft", draftId });
    return true;
  }
  const threadRef = parseScopedThreadKey(rowKey);
  if (threadRef === null) return false;
  openThreadHere(router, { kind: "server", threadRef });
  return true;
}

function isPlainClick(event: MouseEvent): boolean {
  return (
    event.type === "click" &&
    event.button === 0 &&
    !(event.altKey || event.metaKey || event.ctrlKey || event.shiftKey)
  );
}

/**
 * A click on a sidebar thread goes to the pane that shows it, else opens a new tab; Option+click
 * and middle click always open a new tab. Cmd+Option+click opens it in the focused pane. Cmd and
 * Shift+click select rows as stock, and a button of the row keeps its own click.
 */
export function installSidebarNewTabClicks(router: AnyRouter): () => void {
  const onClick = (event: MouseEvent) => {
    const plain = isPlainClick(event);
    if (!plain && !(event.type === "click" ? event.altKey : event.button === 1)) return;
    if (!(event.target instanceof Element) || event.target.closest("button, a, input")) return;
    const key = event.target.closest<HTMLElement>("[data-thread-item]")?.dataset.threadItem;
    const threadRef = key === undefined ? null : parseScopedThreadKey(key);
    if (threadRef === null) return;
    if (plain && !clickOpensNewTab(threadRef)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.altKey && (event.metaKey || event.ctrlKey)) {
      openThreadHere(router, { kind: "server", threadRef });
    } else {
      openThreadInNewTab(router, threadRef);
    }
  };
  document.addEventListener("click", onClick, true);
  document.addEventListener("auxclick", onClick, true);
  return () => {
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("auxclick", onClick, true);
  };
}
