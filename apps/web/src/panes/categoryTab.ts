import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { isListedThreadLineage } from "@t3tools/contracts";
import type { AnyRouter } from "@tanstack/react-router";

import { toastManager } from "../components/ui/toast";
import { readThreadShells } from "../state/entities";
import type { ThreadCategory } from "./categoryStore";
import { openNewTab, readPaneAreaSize } from "./paneActions";
import { createGridTab, type PaneContainerSize } from "./paneTree";
import { readThreadCategory } from "./threadCategory";

// A chat in a smaller pane is hard to read.
const PANE_WIDTH_PX = 380;
const PANE_HEIGHT_PX = 260;

/** How many panes of a readable size fit, at most three across and two down. */
export function gridThatFits(area: PaneContainerSize): { columns: number; rows: number } {
  const fits = (size: number, pane: number, most: number) =>
    Math.min(most, Math.max(1, Math.floor(size / pane)));
  return {
    columns: fits(area.width, PANE_WIDTH_PX, 3),
    rows: fits(area.height, PANE_HEIGHT_PX, 2),
  };
}

const lastUsedAt = (thread: Pick<EnvironmentThreadShell, "latestUserMessageAt" | "createdAt">) =>
  Date.parse(thread.latestUserMessageAt ?? thread.createdAt) || 0;

/**
 * Opens the open threads of a category in a new tab, one pane each, the last used first. A thread
 * that another tab shows moves here. Threads that do not fit stay in the sidebar.
 */
export function openCategoryInNewTab(router: AnyRouter, category: ThreadCategory): void {
  const now = new Date().toISOString();
  const threads = readThreadShells()
    .filter(
      (thread) =>
        isListedThreadLineage(thread.lineage) &&
        thread.archivedAt === null &&
        thread.settledOverride !== "settled" &&
        !effectiveSnoozed(thread, { now }) &&
        readThreadCategory(scopeThreadRef(thread.environmentId, thread.id)).id === category.id,
    )
    .toSorted((left, right) => lastUsedAt(right) - lastUsedAt(left));
  if (threads.length === 0) {
    toastManager.add({ type: "info", title: `No open threads in ${category.name}` });
    return;
  }
  const { columns, rows } = gridThatFits(readPaneAreaSize());
  const shown = threads.slice(0, columns * rows);
  openNewTab(
    router,
    createGridTab(
      shown.map((thread) => ({
        kind: "server",
        threadRef: scopeThreadRef(thread.environmentId, thread.id),
      })),
      columns,
    ),
  );
  if (shown.length < threads.length) {
    toastManager.add({
      type: "info",
      title: `Opened ${shown.length} of ${threads.length} threads in ${category.name}`,
      description: "The ones you used last. The others are in the sidebar.",
    });
  }
}
