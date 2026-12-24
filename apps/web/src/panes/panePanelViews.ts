import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";

// No import of app code: paneContext.tsx loads this file, and upstream tests that mock single
// hook modules (DiffPanel.browser.test.tsx) load paneContext.tsx.

type PaneWidth = "narrow" | "wide";

/** The mounted chat views of each thread, by the width of their pane. */
const panelViews = new Map<string, Record<PaneWidth, number>>();

/** Records one mounted chat view of a thread. Returns the function that removes the record. */
export function trackPanePanelView(threadRef: ScopedThreadRef, narrow: boolean): () => void {
  const threadKey = scopedThreadKey(threadRef);
  const width: PaneWidth = narrow ? "narrow" : "wide";
  const views = panelViews.get(threadKey) ?? { narrow: 0, wide: 0 };
  panelViews.set(threadKey, { ...views, [width]: views[width] + 1 });
  return () => {
    const current = panelViews.get(threadKey);
    if (current === undefined) return;
    const next = { ...current, [width]: current[width] - 1 };
    if (next.narrow === 0 && next.wide === 0) panelViews.delete(threadKey);
    else panelViews.set(threadKey, next);
  };
}

/** True when every pane that shows the thread is too narrow for the right panel. */
export function isOnlyInNarrowPanes(threadRef: ScopedThreadRef): boolean {
  const views = panelViews.get(scopedThreadKey(threadRef));
  return views !== undefined && views.narrow > 0 && views.wide === 0;
}

/**
 * The threads whose panel covers the chat in a narrow pane. Only a request of the user puts a
 * thread here. A panel that was open when its pane became narrow, or that an agent opened, stays
 * hidden, and the pane shows its chat.
 */
export const useCoveringPanels = create<{ readonly threadKeys: ReadonlySet<string> }>(() => ({
  threadKeys: new Set(),
}));

export function setPanelCovers(threadKey: string, covers: boolean): void {
  const { threadKeys } = useCoveringPanels.getState();
  if (threadKeys.has(threadKey) === covers) return;
  const next = new Set(threadKeys);
  if (covers) next.add(threadKey);
  else next.delete(threadKey);
  useCoveringPanels.setState({ threadKeys: next });
}
