import { create } from "zustand";

interface PaneZoomState {
  /** Tabs that show only their focused pane. Not persisted: a restart shows every pane. */
  readonly zoomedTabIds: ReadonlyArray<string>;
}

export const usePaneZoomStore = create<PaneZoomState>()(() => ({ zoomedTabIds: [] }));

export function setTabZoomed(tabId: string, zoomed: boolean): void {
  usePaneZoomStore.setState((state) => {
    if (state.zoomedTabIds.includes(tabId) === zoomed) return state;
    return {
      zoomedTabIds: zoomed
        ? [...state.zoomedTabIds, tabId]
        : state.zoomedTabIds.filter((id) => id !== tabId),
    };
  });
}

export function toggleTabZoom(tabId: string): void {
  setTabZoomed(tabId, !usePaneZoomStore.getState().zoomedTabIds.includes(tabId));
}

/** A tab of one pane has nothing to hide, whatever the store holds. */
export function useTabZoomed(tabId: string, paneCount: number): boolean {
  return usePaneZoomStore((state) => state.zoomedTabIds.includes(tabId)) && paneCount > 1;
}
