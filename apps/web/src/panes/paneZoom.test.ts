import { beforeEach, describe, expect, it } from "vite-plus/test";

import { setTabZoomed, toggleTabZoom, usePaneZoomStore } from "./paneZoom";

describe("paneZoom", () => {
  beforeEach(() => usePaneZoomStore.setState({ zoomedTabIds: [] }));

  it("zooms each tab on its own, and shows every pane again on the second press", () => {
    toggleTabZoom("a");
    toggleTabZoom("b");
    expect(usePaneZoomStore.getState().zoomedTabIds).toEqual(["a", "b"]);
    toggleTabZoom("a");
    expect(usePaneZoomStore.getState().zoomedTabIds).toEqual(["b"]);
  });

  it("changes nothing for a tab that already has the wanted state", () => {
    const before = usePaneZoomStore.getState();
    setTabZoomed("a", false);
    expect(usePaneZoomStore.getState()).toBe(before);
  });
});
