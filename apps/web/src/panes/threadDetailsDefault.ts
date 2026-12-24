import { useReadoutSettingsStore } from "./readoutSettings";

const OPEN = { inlineOpen: true, popoverOpen: false };
const CLOSED = { inlineOpen: false, popoverOpen: false };

/**
 * The thread details of a thread that the user did not open or close. The stock store keeps only
 * the threads that differ from it. Two constants, because a store selector returns the value.
 */
export function defaultThreadPanelVisibility() {
  return useReadoutSettingsStore.getState().threadDetailsStartClosed ? CLOSED : OPEN;
}
