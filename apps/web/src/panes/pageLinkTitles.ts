import { useAtomValue } from "@effect/atom-react";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";

import { environmentThreadDetails } from "../state/threads";
import { collectThreadArtifacts, pageUrlKey } from "./threadArtifacts";

/**
 * Only the Grippy API knows the title of a page, and it needs the user's console login. A message
 * with a page link therefore asks the agent for the title. The agent writes `[title](url)`, the
 * thread's artifacts collect it, and the user bubble then shows the title on the link.
 */
const OPEN = "<t3-page-title-note>";
const CLOSE = "</t3-page-title-note>";
const NOTE = `${OPEN}This message links Grippy Pages. For each one whose title you have not written in this thread yet, read its title (the first line of \`tip grippy call pagesRead --arg pageId=<id> | grep -o '<title>[^<]*' | head -1\`, with JSON and HTML escapes decoded) and write it once in your last message as a Markdown link: [<title>](<page URL>).${CLOSE}`;
const NOTE_SUFFIX = new RegExp(`\\n*${OPEN}[\\s\\S]*?${CLOSE}\\s*$`);
// A bare link: not the target of a Markdown link, and not inside `<...>`.
const BARE_PAGE_URL =
  /(?<![(<[\]"'`])https:\/\/[a-z0-9.-]*tutorintelligence\.com\/(?:internal\/)?pages\/[A-Za-z0-9_-]+(?:\?[^\s)>\]]*)?/g;

export function withPageTitleNote(text: string): string {
  if (text.trimStart().startsWith("/")) return text;
  const hasPage = [...text.matchAll(BARE_PAGE_URL)].some((match) => pageUrlKey(match[0]) !== null);
  return hasPage ? `${text}\n\n${NOTE}` : text;
}

export function withoutPageTitleNote(text: string): string {
  return text.includes(OPEN) ? text.replace(NOTE_SUFFIX, "") : text;
}

function escapeLinkText(title: string): string {
  return title.replace(/[\\[\]]/g, "\\$&");
}

/** Each bare page link of `text` whose title is known, as a Markdown link with that title. */
export function withPageLinkTitles(text: string, titles: ReadonlyMap<string, string>): string {
  if (titles.size === 0) return text;
  return text.replace(BARE_PAGE_URL, (url) => {
    const key = pageUrlKey(url);
    const title = key === null ? undefined : titles.get(key);
    return title === undefined ? url : `[${escapeLinkText(title)}](${url})`;
  });
}

const EMPTY_TITLES: ReadonlyMap<string, string> = new Map();

// A string, so a streaming item that changes no title notifies no row.
const pageTitlesAtom = Atom.family((key: string) => {
  const ref = JSON.parse(key) as ScopedThreadRef;
  return Atom.make((get) => {
    const items = get(environmentThreadDetails.timelineVisibleTurnItemsAtom(ref));
    const entries = collectThreadArtifacts(items).refs.flatMap((entry) =>
      entry.title !== undefined && pageUrlKey(entry.url) !== null
        ? [[entry.url, entry.title] as const]
        : [],
    );
    return JSON.stringify(entries);
  }).pipe(Atom.setIdleTTL(0), Atom.withLabel("fork:thread-page-titles"));
});

const NO_TITLES_ATOM = Atom.make("[]");
const parsedTitles = new Map<string, ReadonlyMap<string, string>>();

/** The page titles that the thread's items name, by page URL without query. */
export function usePageLinkTitles(threadRef: ScopedThreadRef | null): ReadonlyMap<string, string> {
  const serialized = useAtomValue(
    threadRef === null
      ? NO_TITLES_ATOM
      : pageTitlesAtom(
          JSON.stringify({ environmentId: threadRef.environmentId, threadId: threadRef.threadId }),
        ),
  );
  if (serialized === "[]") return EMPTY_TITLES;
  let titles = parsedTitles.get(serialized);
  if (titles === undefined) {
    titles = new Map(JSON.parse(serialized) as Array<[string, string]>);
    if (parsedTitles.size > 50) parsedTitles.clear();
    parsedTitles.set(serialized, titles);
  }
  return titles;
}
