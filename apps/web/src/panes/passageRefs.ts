import type { HandoffTimelineRun } from "@t3tools/client-runtime/handoff";

import type { MessagesTimelineRow } from "../components/chat/MessagesTimeline.logic";

/**
 * Passage numbers, as the margin numbers of a printed Plato ("514a"): the number of the turn, then
 * a letter for each block of the reply. FORK.md "Passage numbers".
 */

/** 0 → a, 25 → z, 26 → aa. */
export function passageLetter(index: number): string {
  let letters = "";
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    letters = String.fromCharCode(97 + ((rest - 1) % 26)) + letters;
  }
  return letters;
}

/** The inverse of `passageLetter`. */
export function passageIndex(letters: string): number {
  let index = 0;
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 96);
  return index - 1;
}

export interface PassageLabels {
  /** Message id → its number: the turn's ordinal, `12`, or `12.1` for an earlier reply of turn 12. */
  readonly byMessage: ReadonlyMap<string, string>;
  /** The number of the last reply in the thread, which a reference without a number means. */
  readonly latest: string | null;
}

/**
 * The number of a reply is its turn's ordinal, so loading older history never renumbers it. The
 * last reply of a turn is the reply, `12`; earlier ones of the same turn are `12.1`, `12.2`.
 */
export function passageLabels(
  rows: ReadonlyArray<MessagesTimelineRow>,
  runs: ReadonlyArray<Pick<HandoffTimelineRun, "id" | "ordinal">>,
): PassageLabels {
  const ordinalOf = new Map(runs.map((run) => [run.id, run.ordinal]));
  const repliesByRun = new Map<string, string[]>();
  for (const row of rows) {
    if (row.kind !== "message" || row.message.role !== "assistant" || !row.message.runId) continue;
    const replies = repliesByRun.get(row.message.runId) ?? [];
    replies.push(row.message.id);
    repliesByRun.set(row.message.runId, replies);
  }
  const byMessage = new Map<string, string>();
  let latest: string | null = null;
  for (const [runId, replies] of repliesByRun) {
    const ordinal = ordinalOf.get(runId as HandoffTimelineRun["id"]);
    if (ordinal === undefined) continue;
    replies.forEach((messageId, index) => {
      const label = index === replies.length - 1 ? `${ordinal}` : `${ordinal}.${index + 1}`;
      byMessage.set(messageId, label);
    });
  }
  for (let index = rows.length - 1; index >= 0 && latest === null; index--) {
    const row = rows[index]!;
    if (row.kind === "message" && row.message.role === "assistant") {
      latest = byMessage.get(row.message.id) ?? null;
    }
  }
  return { byMessage, latest };
}

export interface PassageRef {
  /** Where `^` starts and where the reference ends, in the prompt. */
  readonly start: number;
  readonly end: number;
  /** `12` or `12.1`; null means the latest reply. */
  readonly message: string | null;
  /** First and last letter; null means the whole reply. */
  readonly first: string | null;
  readonly last: string | null;
}

// `^12b`, `^12b-d`, `^12.1c`, `^b` (latest reply), `^12` (the whole reply). Letters stop at three:
// 26 + 26² + 26³ blocks is more than any reply holds.
const REF = /(?<=^|\s)\^(\d{1,6}(?:\.\d{1,3})?)?([a-z]{1,3})?(?:-([a-z]{1,3}))?/g;

function refAt(match: RegExpMatchArray): PassageRef | null {
  const [token, message, first, last] = match;
  if (message === undefined && first === undefined) return null;
  if (last !== undefined && first === undefined) return null;
  return {
    start: match.index!,
    end: match.index! + token.length,
    message: message ?? null,
    first: first ?? null,
    last: last ?? first ?? null,
  };
}

/** References that a whitespace character ends: the ones the user finished typing. */
export function completedPassageRefs(text: string): PassageRef[] {
  const refs: PassageRef[] = [];
  for (const match of text.matchAll(REF)) {
    const ref = refAt(match);
    if (ref !== null && /\s/.test(text[ref.end] ?? "")) refs.push(ref);
  }
  return refs;
}

/** The reference that ends at the caret, while it is typed. */
export function passageRefAtCursor(text: string, cursor: number): PassageRef | null {
  for (const match of text.slice(0, cursor).matchAll(REF)) {
    const ref = refAt(match);
    if (ref !== null && ref.end === cursor) return ref;
  }
  return null;
}
