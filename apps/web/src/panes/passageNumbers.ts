import {
  MessageId,
  type AssistantCitation,
  type EnvironmentId,
  type ThreadId,
} from "@t3tools/contracts";

import {
  captureAssistantTextSelection,
  type AssistantCitationSourceAnchor,
} from "../lib/assistantTextSelection";
import { observeResize } from "../lib/observeResize";
import { passageIndex, passageLetter, type PassageLabels, type PassageRef } from "./passageRefs";
import "./passageNumbers.css";

const SOURCE = "[data-assistant-citation-source]";
const VIEWPORT = "[data-assistant-citation-viewport]";
const MARKDOWN = ":scope > .chat-markdown";

/**
 * The blocks of one rendered reply, in reading order: each paragraph, heading, code block and
 * quote, each item of a top-level list and each body row of a table. A nested list belongs to its
 * item.
 */
export function passageBlocks(source: Element): HTMLElement[] {
  const root = source.querySelector<HTMLElement>(MARKDOWN);
  if (root === null) return [];
  const blocks: HTMLElement[] = [];
  for (const child of root.children) {
    if (!(child instanceof HTMLElement) || child.tagName === "HR") continue;
    if (child.tagName === "UL" || child.tagName === "OL") {
      for (const item of child.children) if (item instanceof HTMLElement) blocks.push(item);
      continue;
    }
    const rows = child.querySelectorAll<HTMLElement>(
      ":scope table > tbody > tr, :scope > tbody > tr",
    );
    if (rows.length > 0) blocks.push(...rows);
    else blocks.push(child);
  }
  return blocks;
}

const GUTTER = "data-passage-gutter";

/**
 * The column of numbers of one reply: an element of the fork at the end of the reply's element,
 * hidden from the accessibility tree, from find and from citations (`aria-hidden`).
 */
function gutterOf(source: HTMLElement): HTMLElement {
  const existing = source.querySelector<HTMLElement>(`:scope > [${GUTTER}]`);
  if (existing) return existing;
  const gutter = document.createElement("div");
  gutter.setAttribute(GUTTER, "");
  gutter.setAttribute("aria-hidden", "true");
  gutter.setAttribute("data-thread-find-ignore", "");
  source.append(gutter);
  return gutter;
}

/** Writes the number of each reply and each of its blocks into the DOM, for the margin and the input. */
export function applyPassageNumbers(viewport: HTMLElement, labels: PassageLabels): void {
  for (const source of viewport.querySelectorAll<HTMLElement>(SOURCE)) {
    const label = labels.byMessage.get(source.dataset.assistantCitationSource ?? "");
    const root = source.querySelector<HTMLElement>(MARKDOWN);
    const blocks = label === undefined ? [] : passageBlocks(source);
    const current = new Set(blocks);
    for (const stale of source.querySelectorAll<HTMLElement>("[data-passage-ref]")) {
      if (!current.has(stale)) delete stale.dataset.passageRef;
    }
    if (label === undefined || root === null) {
      delete source.dataset.passageMessage;
      delete source.dataset.passageLatest;
      root?.removeAttribute("data-passage-numbered");
      source.querySelector(`:scope > [${GUTTER}]`)?.remove();
      continue;
    }
    source.dataset.passageMessage = label;
    if (labels.latest === label) source.dataset.passageLatest = "";
    else delete source.dataset.passageLatest;
    root.dataset.passageNumbered = "";
    const gutter = gutterOf(source);
    const top = source.getBoundingClientRect().top;
    blocks.forEach((block, index) => {
      const ref = `${label}${passageLetter(index)}`;
      if (block.dataset.passageRef !== ref) block.dataset.passageRef = ref;
      const number =
        (gutter.children[index] as HTMLElement | undefined) ??
        gutter.appendChild(document.createElement("span"));
      if (number.textContent !== ref) number.textContent = ref;
      if (number.dataset.passageFor !== ref) number.dataset.passageFor = ref;
      const offset = `${Math.round(block.getBoundingClientRect().top - top)}px`;
      if (number.style.top !== offset) number.style.top = offset;
    });
    while (gutter.children.length > blocks.length) gutter.lastElementChild!.remove();
  }
}

/** True for a change that the numbers themselves made. */
function isOwnChange(record: MutationRecord): boolean {
  const target = record.target instanceof Element ? record.target : record.target.parentElement;
  if (target?.closest(`[${GUTTER}]`)) return true;
  const nodes = [...record.addedNodes, ...record.removedNodes];
  return (
    nodes.length > 0 && nodes.every((node) => node instanceof Element && node.hasAttribute(GUTTER))
  );
}

/** Numbers the replies of `viewport` now and after each change of its DOM, once per frame. */
export function observePassageNumbers(
  viewport: HTMLElement,
  initialLabels: PassageLabels,
): { readonly setLabels: (labels: PassageLabels) => void; readonly dispose: () => void } {
  let labels = initialLabels;
  let frame: number | null = null;
  const refresh = () => {
    if (frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      applyPassageNumbers(viewport, labels);
    });
  };
  const observer = new MutationObserver((records) => {
    if (!records.every(isOwnChange)) refresh();
  });
  observer.observe(viewport, { childList: true, subtree: true, characterData: true });
  const stopResize = observeResize(viewport, refresh);
  refresh();
  return {
    setLabels: (next) => {
      labels = next;
      refresh();
    },
    dispose: () => {
      observer.disconnect();
      stopResize();
      if (frame !== null) cancelAnimationFrame(frame);
      for (const gutter of viewport.querySelectorAll(`[${GUTTER}]`)) gutter.remove();
      for (const element of viewport.querySelectorAll<HTMLElement>("[data-passage-ref]")) {
        delete element.dataset.passageRef;
      }
      for (const element of viewport.querySelectorAll<HTMLElement>("[data-passage-numbered]")) {
        delete element.dataset.passageNumbered;
      }
      for (const element of viewport.querySelectorAll<HTMLElement>("[data-passage-message]")) {
        delete element.dataset.passageMessage;
        delete element.dataset.passageLatest;
      }
    },
  };
}

/** The block that a click on a margin number quotes. */
export function blockOfNumber(number: Element): HTMLElement | null {
  const source = number.closest<HTMLElement>(SOURCE);
  const ref = (number as HTMLElement).dataset.passageFor;
  if (!source || !ref) return null;
  return source.querySelector<HTMLElement>(`[data-passage-ref="${CSS.escape(ref)}"]`);
}

/** The blocks that `ref` names in the chat of `scope`, or null when the reply is not on screen. */
export function resolvePassageRef(scope: ParentNode, ref: PassageRef): HTMLElement[] | null {
  const viewport = scope.querySelector<HTMLElement>(VIEWPORT);
  const source =
    ref.message === null
      ? viewport?.querySelector<HTMLElement>(`${SOURCE}[data-passage-latest]`)
      : viewport?.querySelector<HTMLElement>(
          `${SOURCE}[data-passage-message="${CSS.escape(ref.message)}"]`,
        );
  if (!source) return null;
  const blocks = passageBlocks(source);
  if (ref.first === null) return blocks.length > 0 ? blocks : null;
  const first = passageIndex(ref.first);
  const last = passageIndex(ref.last ?? ref.first);
  if (first > last || last >= blocks.length) return null;
  return blocks.slice(first, last + 1);
}

/** The stock citation of the text of `blocks`, as the Quote button of a selection makes it. */
export function citationOfBlocks(
  blocks: ReadonlyArray<HTMLElement>,
): { citation: AssistantCitation; anchor: AssistantCitationSourceAnchor } | null {
  const first = blocks[0];
  const last = blocks.at(-1);
  const viewport = first?.closest<HTMLElement>(VIEWPORT);
  if (!first || !last || !viewport) return null;
  const range = document.createRange();
  range.setStart(first, 0);
  range.setEnd(last, last.childNodes.length);
  const selection = {
    isCollapsed: false,
    rangeCount: 1,
    getRangeAt: () => range,
  } as unknown as Selection;
  const captured = captureAssistantTextSelection(viewport, selection);
  const { assistantCitationSource, assistantCitationEnvironment, assistantCitationThread } =
    captured?.source.dataset ?? {};
  if (
    !captured ||
    !assistantCitationSource ||
    !assistantCitationEnvironment ||
    !assistantCitationThread
  ) {
    return null;
  }
  return {
    citation: {
      version: 1,
      environmentId: assistantCitationEnvironment as EnvironmentId,
      threadId: assistantCitationThread as ThreadId,
      messageId: MessageId.make(assistantCitationSource),
      ...captured.selector,
    },
    anchor: { source: captured.source, range: captured.range, viewport },
  };
}

/** Marks the blocks that the reference being typed names; an empty list clears the mark. */
export function markPassageTarget(scope: ParentNode, blocks: ReadonlyArray<HTMLElement>): void {
  for (const element of scope.querySelectorAll<HTMLElement>("[data-passage-target]")) {
    if (!blocks.includes(element)) delete element.dataset.passageTarget;
  }
  for (const block of blocks) {
    block.dataset.passageTarget = "";
    const source = block.closest(SOURCE);
    const number = source?.querySelector<HTMLElement>(
      `:scope > [${GUTTER}] > [data-passage-for="${CSS.escape(block.dataset.passageRef ?? "")}"]`,
    );
    if (number) number.dataset.passageTarget = "";
  }
}
