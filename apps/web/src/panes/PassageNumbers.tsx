import type { AssistantCitation } from "@t3tools/contracts";
import type { HandoffTimelineRun } from "@t3tools/client-runtime/handoff";
import { useEffect, useRef } from "react";

import type { MessagesTimelineRow } from "../components/chat/MessagesTimeline.logic";
import type { AssistantCitationSourceAnchor } from "../lib/assistantTextSelection";
import { blockOfNumber, citationOfBlocks, observePassageNumbers } from "./passageNumbers";
import { useStableCallback } from "../hooks/useStableCallback";
import { passageLabels } from "./passageRefs";
import { useReadoutSettingsStore } from "./readoutSettings";

/**
 * Numbers the blocks of each reply in the timeline's margin. A click on a number quotes that block
 * in the input, as the stock Quote button of a selection does. Renders nothing.
 */
export function PassageNumbers({
  viewport,
  rows,
  runs,
  onCite,
}: {
  viewport: HTMLElement | null;
  rows: ReadonlyArray<MessagesTimelineRow>;
  runs: ReadonlyArray<HandoffTimelineRun>;
  onCite?:
    | ((citation: AssistantCitation, anchor: AssistantCitationSourceAnchor) => boolean)
    | undefined;
}) {
  const enabled = useReadoutSettingsStore((settings) => settings.passageNumbers);
  const labels = passageLabels(rows, runs);
  const readLabels = useStableCallback(() => labels);
  const cite = useStableCallback(
    (citation: AssistantCitation, anchor: AssistantCitationSourceAnchor) =>
      onCite?.(citation, anchor) ?? false,
  );
  const numbersRef = useRef<ReturnType<typeof observePassageNumbers> | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- new rows can keep the DOM and change the numbers
  useEffect(() => numbersRef.current?.setLabels(labels), [labels]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- writes the numbers into the timeline DOM that LegendList owns and follows its changes
  useEffect(() => {
    if (!viewport || !enabled) return;
    const numbers = observePassageNumbers(viewport, readLabels());
    numbersRef.current = numbers;
    const click = (event: MouseEvent) => {
      if (event.button !== 0 || !(event.target instanceof Element)) return;
      const number = event.target.closest("[data-passage-for]");
      const block = number ? blockOfNumber(number) : null;
      const cited = block ? citationOfBlocks([block]) : null;
      if (!cited) return;
      event.preventDefault();
      cite(cited.citation, cited.anchor);
    };
    viewport.addEventListener("click", click);
    return () => {
      viewport.removeEventListener("click", click);
      numbersRef.current = null;
      numbers.dispose();
    };
  }, [cite, enabled, readLabels, viewport]);

  return null;
}
