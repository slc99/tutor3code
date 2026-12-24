import type { ResolvedKeybindingRule, ResolvedKeybindingsConfig } from "@t3tools/contracts";

import { resolveShortcutCommand, type ShortcutEventLike } from "../keybindings";
import { isAccentKey } from "./paneAccentKey";
import { isPaneCommand, livePaneRules, type PaneCommand } from "./paneKeybindings";

/** Read at event time. */
export interface PaneKeyState {
  /** Panes of the active tab. */
  readonly paneCount: number;
  readonly tabCount: number;
  readonly terminalFocus: boolean;
  readonly modelPickerOpen: boolean;
  /**
   * True when focus is in a text field whose caret is not at the end of its text. Read only for
   * a key that resolves to the scroll command, because the answer costs a DOM range.
   */
  readonly caretBeforeTextEnd: () => boolean;
  /**
   * Read only for a key that resolves to the stop command. True when the chat view of the
   * focused pane can stop a turn now. The two readers after it are also read for a split on the
   * copy key.
   */
  readonly turnStoppable: () => boolean;
  /** True while text is selected, in the focused text field or on the page. */
  readonly textSelected: () => boolean;
  /**
   * True while focus is in the right panel, in the floating preview or in a dialog. Their
   * surfaces have their own copy key.
   */
  readonly rightPanelFocus: () => boolean;
  /**
   * The four readers below are read only for a key that resolves to the focus-input command.
   * True while focus is in a browser preview, where the stock key on the same chord focuses
   * the URL field.
   */
  readonly browserPreviewFocus: () => boolean;
  /** True while a modal dialog, a menu or a popup is open. */
  readonly floatingLayerOpen: () => boolean;
  /** True when the focused pane shows a composer that can take the caret. */
  readonly composerShown: () => boolean;
  /** True while the caret is in the composer of the focused pane. */
  readonly caretInComposer: () => boolean;
  /**
   * Read only for a key that resolves to a message jump. True when the focused pane shows a
   * chat.
   */
  readonly messageJumpAvailable: () => boolean;
}

export interface PaneKeyDeps {
  readonly keybindings: () => ResolvedKeybindingsConfig;
  readonly state: () => PaneKeyState;
  /** True while another surface owns the keyboard, such as the command palette. */
  readonly suspended: (event: KeyboardEvent) => boolean;
  readonly run: (command: PaneCommand) => void;
  /** Keeps the accent of a Mac's Option key out of the text fields (paneAccentKey.ts). */
  readonly holdAccent: () => void;
  readonly platform?: string;
}

// A held key must not split, open or close once for each repeat.
const SINGLE_SHOT_COMMANDS: ReadonlySet<PaneCommand> = new Set([
  "layout.splitRight",
  "layout.splitDown",
  "layout.closePane",
  "layout.closePaneNow",
  "layout.newTab",
  "layout.closeTab",
  "layout.scrollToEnd",
  "layout.stopTurn",
  "layout.focusInput",
  // A held key must not ask for one page of older turns after the other.
  "layout.previousMessage",
  "layout.nextMessage",
  "layout.toggleZoom",
  "layout.renameTab",
  "layout.setCategory",
  "layout.evenPanes",
  "layout.cycleLayout",
  "layout.paneToNewTab",
  "layout.togglePassageNumbers",
]);

/** A rebound rule may carry no condition, so each command also has its own. */
function isPaneCommandActive(command: PaneCommand, state: PaneKeyState): boolean {
  const multiPane = state.paneCount > 1;
  const multiTab = state.tabCount > 1;
  switch (command) {
    case "layout.splitRight":
    case "layout.splitDown":
    case "layout.evenPanes":
      // The terminal has its own split on these keys.
      return !state.terminalFocus;
    case "layout.focusLeft":
    case "layout.focusRight":
    case "layout.focusUp":
    case "layout.focusDown":
    case "layout.nextPane":
    case "layout.previousPane":
    case "layout.toggleZoom":
      return multiPane;
    case "layout.movePaneNext":
    case "layout.movePanePrevious":
    case "layout.cycleLayout":
    case "layout.paneToNewTab":
      return multiPane && !state.terminalFocus;
    case "layout.closePane":
    case "layout.closePaneNow":
      // The last pane of the last tab never closes, so the key keeps its stock meaning.
      return multiPane || multiTab;
    case "layout.toggleMusic":
      // Retired (paneKeybindings.ts of the contracts).
      return false;
    case "layout.nextTab":
    case "layout.previousTab":
      // With one tab the key does nothing, where a Tab key would move the DOM focus.
      return true;
    case "layout.newTab":
    case "layout.renameTab":
    case "layout.setCategory":
    case "layout.focusInput":
      // The rules of the focus-input key need the pressed chord. They are applied after the
      // chord matched.
      return true;
    case "layout.scrollToEnd":
    case "layout.stopTurn":
    case "layout.previousMessage":
    case "layout.nextMessage":
    case "layout.togglePassageNumbers":
      // The terminal keeps its own keys. The caret rule of the scroll key, the three rules of
      // the stop key and the rule of the message jumps are applied after the chord matched.
      return !state.terminalFocus;
    case "layout.closeTab":
      return multiTab;
    default:
      // Tab jumps share mod+1..9 with the model picker's jumps.
      return multiTab && !state.modelPickerOpen;
  }
}

/**
 * The default stop key is the copy key where mod is Ctrl, and a rebound one can be. It is a pane
 * key only while a turn can stop and the key has no other use: no selected text to copy, and no
 * focus in a surface (spreadsheet, browser page, preview) that reads the key itself.
 */
function stopKeyIsFree(state: PaneKeyState, event: ShortcutEventLike): boolean {
  if (!state.turnStoppable() || state.rightPanelFocus()) return false;
  // Escape copies nothing, so selected text does not matter. It closes a layer first, and it
  // belongs to a text field that is not the composer.
  return isEscape(event)
    ? !state.floatingLayerOpen() && !isTextField(event.target)
    : !state.textSelected();
}

const isEscape = (event: ShortcutEventLike) => event.key === "Escape";

const isTextField = (target: EventTarget | null | undefined) =>
  typeof Element !== "undefined" &&
  target instanceof Element &&
  target.matches("input, textarea, select");

// Escapes that closed something. The layer can be gone when the key reaches the bubble phase.
const usedEscapes = new WeakSet<KeyboardEvent>();

/** Cmd+C or Ctrl+C: a split on this chord never takes a copy. */
function splitKeyIsFree(state: PaneKeyState, event: ShortcutEventLike): boolean {
  const copyChord =
    (event.metaKey || event.ctrlKey) &&
    !event.shiftKey &&
    !event.altKey &&
    event.key.toLowerCase() === "c";
  return !copyChord || (!state.rightPanelFocus() && !state.textSelected());
}

/**
 * The focus-input key works from any focus, with four exceptions. A second press, with the
 * caret already in the composer, goes to the browser (its address bar on the web). A repeat of
 * a held key is still the first press, so it never reaches the browser.
 */
function focusInputKeyIsFree(state: PaneKeyState, event: ShortcutEventLike): boolean {
  // Ctrl+L, the default chord where mod is Ctrl, is "clear screen" in a shell.
  if (state.terminalFocus && isCtrlL(event)) return false;
  if (state.browserPreviewFocus() || state.floatingLayerOpen() || !state.composerShown()) {
    return false;
  }
  return event.repeat === true || !state.caretInComposer();
}

function isCtrlL(event: ShortcutEventLike): boolean {
  return (
    event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.altKey &&
    event.key.toLowerCase() === "l"
  );
}

const paneRulesByList = new WeakMap<
  ResolvedKeybindingsConfig,
  ReadonlyArray<ResolvedKeybindingRule>
>();

function paneRulesOf(keybindings: ResolvedKeybindingsConfig) {
  let rules = paneRulesByList.get(keybindings);
  if (rules === undefined) {
    rules = livePaneRules(keybindings);
    paneRulesByList.set(keybindings, rules);
  }
  return rules;
}

/**
 * The pane command of a key event, or null. Only the pane rules that own their chord are read
 * (see `livePaneRules`), so the result does not depend on where the pane defaults sit among the
 * stock defaults, and a rule that the user put on a pane chord later still wins.
 */
export function resolvePaneCommand(
  event: ShortcutEventLike,
  keybindings: ResolvedKeybindingsConfig,
  state: PaneKeyState,
  platform?: string,
): PaneCommand | null {
  const activeRules = paneRulesOf(keybindings).filter(
    (rule) => isPaneCommand(rule.command) && isPaneCommandActive(rule.command, state),
  );
  const command = resolveShortcutCommand(event, activeRules, {
    ...(platform === undefined ? {} : { platform }),
    context: {
      terminalFocus: state.terminalFocus,
      modelPickerOpen: state.modelPickerOpen,
      paneMultiPane: state.paneCount > 1,
      paneMultiTab: state.tabCount > 1,
    },
  });
  if (command === null || !isPaneCommand(command)) return null;
  // In a text field the key first moves the caret to the end of the text, as it does natively.
  if (command === "layout.scrollToEnd" && state.caretBeforeTextEnd()) return null;
  if (command === "layout.stopTurn" && !stopKeyIsFree(state, event)) return null;
  if (
    (command === "layout.splitRight" || command === "layout.splitDown") &&
    !splitKeyIsFree(state, event)
  ) {
    return null;
  }
  if (
    (command === "layout.previousMessage" || command === "layout.nextMessage") &&
    !state.messageJumpAvailable()
  ) {
    return null;
  }
  if (command === "layout.focusInput" && !focusInputKeyIsFree(state, event)) {
    return null;
  }
  return command;
}

function resolveForDeps(event: KeyboardEvent, deps: PaneKeyDeps): PaneCommand | null {
  // The accent of an earlier press of this key must not block the key.
  if ((event.isComposing && !isAccentKey(event)) || deps.suspended(event)) return null;
  return resolvePaneCommand(event, deps.keybindings(), deps.state(), deps.platform);
}

/**
 * Capture phase, ahead of every stock handler. Returns false for a key that is not an active
 * pane key, so stock handling continues. The layered close and Escape wait for later phases.
 */
export function handleCaptureKey(event: KeyboardEvent, deps: PaneKeyDeps): boolean {
  const command = resolveForDeps(event, deps);
  if (isEscape(event) && command === null) usedEscapes.add(event);
  if (command === null || command === "layout.closePane" || isEscape(event)) return false;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (event.isComposing || event.key === "Dead") deps.holdAccent();
  if (!(event.repeat && SINGLE_SHOT_COMMANDS.has(command))) deps.run(command);
  return true;
}

/**
 * Bubble phase. The stock handlers close a focused terminal or an open right-panel surface in
 * the capture phase and stop the event, so a key that arrives here closes the pane.
 */
export function handleBubbleKey(event: KeyboardEvent, deps: PaneKeyDeps): boolean {
  if (event.defaultPrevented || resolveForDeps(event, deps) !== "layout.closePane") return false;
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) deps.run("layout.closePane");
  return true;
}

/**
 * After every other handler. The prompt editor prevents each Escape, also one it has no use for. One
 * that it uses, to close its menu, it also stops, so that one never arrives here.
 */
export function handleEscape(event: KeyboardEvent, deps: PaneKeyDeps): boolean {
  if (!isEscape(event) || event.repeat || usedEscapes.has(event)) return false;
  if (event.defaultPrevented && !deps.state().caretInComposer()) return false;
  if (resolveForDeps(event, deps) !== "layout.stopTurn") return false;
  event.preventDefault();
  deps.run("layout.stopTurn");
  return true;
}
