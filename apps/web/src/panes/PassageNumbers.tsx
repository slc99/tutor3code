import type { HandoffTimelineRun } from "@t3tools/client-runtime/handoff";
import { useEffect, useRef } from "react";

import type { MessagesTimelineRow } from "../components/chat/MessagesTimeline.logic";
import { observePassageNumbers } from "./passageBlocks";
import { useStableCallback } from "../hooks/useStableCallback";
import { passageLabels } from "./passageRefs";
import { useReadoutSettingsStore } from "./readoutSettings";

/**
 * Numbers the blocks of each reply in the timeline's margin. The numbers are only labels: `!12b`
 * in the input quotes a block (usePassageRefInput.ts). Renders nothing.
 */
export function PassageNumbers({
  viewport,
  rows,
  runs,
}: {
  viewport: HTMLElement | null;
  rows: ReadonlyArray<MessagesTimelineRow>;
  runs: ReadonlyArray<HandoffTimelineRun>;
}) {
  const enabled = useReadoutSettingsStore((settings) => settings.passageNumbers);
  const labels = passageLabels(rows, runs);
  const readLabels = useStableCallback(() => labels);
  const numbersRef = useRef<ReturnType<typeof observePassageNumbers> | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- new rows can keep the DOM and change the numbers
  useEffect(() => numbersRef.current?.setLabels(labels), [labels]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- writes the numbers into the timeline DOM that LegendList owns and follows its changes
  useEffect(() => {
    if (!viewport || !enabled) return;
    const numbers = observePassageNumbers(viewport, readLabels());
    numbersRef.current = numbers;
    return () => {
      numbersRef.current = null;
      numbers.dispose();
    };
  }, [enabled, readLabels, viewport]);

  return null;
}
