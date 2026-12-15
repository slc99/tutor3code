import { serializeAssistantCitation } from "@t3tools/shared/assistantCitations";
import { useEffect, type RefObject } from "react";

import { citationOfBlocks, markPassageTarget, resolvePassageRef } from "./passageNumbers";
import { completedPassageRefs, passageRefAtCursor } from "./passageRefs";
import { useReadoutSettingsStore } from "./readoutSettings";
import { selectionScopeOf } from "./selectionToInput";

interface PassageRefInput {
  readonly formRef: RefObject<HTMLFormElement | null>;
  readonly prompt: string;
  /** The caret in the prompt text, with each chip at its full length. */
  readonly cursor: number;
  /** False while the input answers a question or an approval, or takes no text. */
  readonly enabled: boolean;
  /** The stock edit of the input (`applyPromptReplacement`). */
  readonly replace: (
    start: number,
    end: number,
    text: string,
    options?: { expectedText?: string; expandedCursorAfterReplace?: number },
  ) => boolean;
}

/** The chat that holds `form`: its pane cell or side chat, or the page with one chat. */
function chatOf(form: HTMLFormElement): ParentNode {
  return selectionScopeOf(form) ?? document;
}

/**
 * `!12b` in the input marks block b of reply 12 in the chat while it is typed, and becomes the
 * stock quote chip of that block when a space or a line break ends it (FORK.md "Passage numbers").
 */
export function usePassageRefInput({ formRef, prompt, cursor, enabled, replace }: PassageRefInput) {
  const setting = useReadoutSettingsStore((settings) => settings.passageNumbers);
  const active = setting && enabled;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- turns a finished reference in the typed text into a chip, and marks the one being typed in the chat DOM
  useEffect(() => {
    const form = formRef.current;
    if (!form || !active) return;
    const chat = chatOf(form);
    const typing = passageRefAtCursor(prompt, cursor);
    markPassageTarget(chat, typing ? (resolvePassageRef(chat, typing) ?? []) : []);
    for (const ref of completedPassageRefs(prompt)) {
      const blocks = resolvePassageRef(chat, ref);
      const cited = blocks ? citationOfBlocks(blocks) : null;
      if (!cited) continue;
      const chip = serializeAssistantCitation(cited.citation);
      // The caret goes after the space or line break that ended the reference.
      replace(ref.start, ref.end, chip, {
        expectedText: prompt.slice(ref.start, ref.end),
        expandedCursorAfterReplace: ref.start + chip.length + 1,
      });
      markPassageTarget(chat, []);
      return;
    }
  }, [active, cursor, formRef, prompt, replace]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears the mark when the input goes away
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    return () => markPassageTarget(chatOf(form), []);
  }, [formRef]);
}
