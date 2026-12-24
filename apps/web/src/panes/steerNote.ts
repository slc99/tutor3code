import { withoutPageTitleNote } from "./pageLinkTitles";

/**
 * Builds before 2026-12-19 added a note to a message sent while a turn ran, asking the agent to
 * answer each earlier message under "Answer to: ...". The user found those answers confusing, so
 * no message gets the note now. Messages sent with it still carry it, and their bubbles hide it.
 */
const OLD_NOTE = /\n*<t3-steer-note>[\s\S]*?<\/t3-steer-note>\s*$/;

/** The message without the notes that the app added on send: the old steer note and the page title note. */
export function withoutSteerNote<Message extends { readonly text: string }>(
  message: Message,
): Message {
  const text = withoutPageTitleNote(message.text.replace(OLD_NOTE, ""));
  return text === message.text ? message : { ...message, text };
}
