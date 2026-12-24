import { DEFAULT_RESOLVED_KEYBINDINGS } from "@t3tools/shared/keybindings";
import { describe, expect, it } from "vite-plus/test";

import { composerSubmissionIntentForKey } from "../composer-logic";

const mac = {
  keybindings: DEFAULT_RESOLVED_KEYBINDINGS,
  context: {},
  platform: "MacIntel",
  isSoftwareKeyboardOpen: false,
  isDraftThread: false,
  isRunning: true,
  sendShortcut: "enter" as const,
  prompt: "stop, do this instead",
};
const enter = {
  key: "Enter",
  code: "Enter",
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
};

describe("interrupt and send (c19-interrupt-send)", () => {
  it("Ctrl+Enter on a Mac stops the running turn and sends the typed text", () => {
    expect(composerSubmissionIntentForKey({ ...mac, event: { ...enter, ctrlKey: true } })).toBe(
      "restart",
    );
  });

  it("leaves Cmd+Enter, an empty box, an idle thread and other platforms stock", () => {
    expect(composerSubmissionIntentForKey({ ...mac, event: { ...enter, metaKey: true } })).toBe(
      "alternate",
    );
    for (const changed of [{ prompt: "" }, { isRunning: false }, { platform: "Linux" }]) {
      expect(
        composerSubmissionIntentForKey({ ...mac, ...changed, event: { ...enter, ctrlKey: true } }),
      ).not.toBe("restart");
    }
  });
});
