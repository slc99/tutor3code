import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { type EnvironmentId, ThreadId } from "@t3tools/contracts";
import type { AnyRouter } from "@tanstack/react-router";
import { describe, expect, it, vi } from "vite-plus/test";

import type { ThreadRouteTarget } from "../threadRoutes";
import { openThreadBesidePane } from "./besidePane";
import { literalKey } from "./paneRouteSync";
import { usePaneStore } from "./paneStore";
import { createInitialLayout, getActiveTab, listLeaves } from "./paneTree";

const ref = (threadId: string) => scopeThreadRef("env-1" as EnvironmentId, ThreadId.make(threadId));
const server = (threadId: string): ThreadRouteTarget => ({
  kind: "server",
  threadRef: ref(threadId),
});

const router = {
  state: { matches: [{ params: {} }] },
  navigate: vi.fn(() => Promise.resolve()),
} as unknown as AnyRouter;
const focusedTarget = () =>
  listLeaves(activeTab().root).find((leaf) => leaf.id === activeTab().focusedPaneId)?.target;

function setup() {
  const route = server("parent");
  usePaneStore.setState({
    layout: createInitialLayout(route),
    lastRouteKey: literalKey(route),
    fillingPaneIds: [],
  });
  return getActiveTab(usePaneStore.getState().layout).focusedPaneId;
}

const activeTab = () => getActiveTab(usePaneStore.getState().layout);
const targets = () => listLeaves(activeTab().root).map((leaf) => leaf.target);

describe("openThreadBesidePane", () => {
  it("opens the subagent in a new pane beside the parent, and that pane takes the focus", () => {
    const parentPane = setup();
    expect(openThreadBesidePane(router, ref("child"), parentPane, ref("parent"))).toBe(true);
    expect(targets()).toEqual([server("parent"), server("child")]);
    expect(focusedTarget()).toEqual(server("child"));
  });

  it("adds no second pane for a thread the tab already shows, and focuses that pane", () => {
    const parentPane = setup();
    openThreadBesidePane(router, ref("child"), parentPane, ref("parent"));
    usePaneStore.getState().focusPane(parentPane);
    openThreadBesidePane(router, ref("child"), parentPane, ref("parent"));
    expect(targets()).toEqual([server("parent"), server("child")]);
    expect(focusedTarget()).toEqual(server("child"));
  });

  it("opens nothing for a pane that is gone", () => {
    setup();
    expect(openThreadBesidePane(router, ref("child"), "pane-gone", ref("parent"))).toBe(false);
    expect(targets()).toEqual([server("parent")]);
  });
});
