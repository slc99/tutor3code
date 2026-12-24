import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { selectThreadPanelOpen, useRightPanelStore } from "../rightPanelStore";
import { useReadoutSettingsStore } from "./readoutSettings";

const ref = { environmentId: EnvironmentId.make("env"), threadId: ThreadId.make("thread") };
const open = () =>
  selectThreadPanelOpen(
    useRightPanelStore.getState().threadPanelVisibilityByThreadKey,
    ref,
    "inline",
  );
const saved = () => {
  const partialize = useRightPanelStore.persist.getOptions().partialize;
  const state = partialize?.(useRightPanelStore.getState()) as
    | Pick<ReturnType<typeof useRightPanelStore.getState>, "threadPanelVisibilityByThreadKey">
    | undefined;
  return Object.values(state?.threadPanelVisibilityByThreadKey ?? {});
};

describe("the default of the thread details", () => {
  afterEach(() => {
    useRightPanelStore.setState({ threadPanelVisibilityByThreadKey: {} });
    useReadoutSettingsStore.getState().setReadoutSetting("threadDetailsStartClosed", true);
  });

  it.each([
    ["closed", true],
    ["open", false],
  ])("starts %s, and saves only a thread that differs", (_name, startClosed) => {
    useReadoutSettingsStore.getState().setReadoutSetting("threadDetailsStartClosed", startClosed);
    expect(open()).toBe(!startClosed);
    expect(saved()).toEqual([]);
    useRightPanelStore.getState().setThreadPanelOpen(ref, "inline", startClosed);
    expect(open()).toBe(startClosed);
    expect(saved()).toEqual([{ inlineOpen: startClosed, popoverOpen: false }]);
    useRightPanelStore.getState().setThreadPanelOpen(ref, "inline", !startClosed);
    expect(saved()).toEqual([]);
  });
});
