import type { KeybindingRule } from "@t3tools/contracts";

/**
 * Second keys of commands that a saved keybindings file already names, where a new default does
 * not arrive by itself. The server adds `rule` once to a file that still has `alongside`. They are
 * the no-prefix keys of the user's tmux, and the stop key of the Claude CLI.
 */
export const PANE_LATE_DEFAULT_KEYBINDINGS: ReadonlyArray<{
  readonly id: string;
  readonly alongside: KeybindingRule;
  readonly rule: KeybindingRule;
}> = [
  {
    id: "fork:layout.nextPane:alt+`",
    alongside: { key: "ctrl+tab", command: "layout.nextPane", when: "paneMultiPane" },
    rule: { key: "alt+`", command: "layout.nextPane", when: "paneMultiPane" },
  },
  {
    id: "fork:layout.previousPane:alt+shift+`",
    alongside: { key: "ctrl+shift+tab", command: "layout.previousPane", when: "paneMultiPane" },
    rule: { key: "alt+shift+`", command: "layout.previousPane", when: "paneMultiPane" },
  },
  {
    id: "fork:layout.stopTurn:escape",
    alongside: { key: "ctrl+c", command: "layout.stopTurn", when: "!terminalFocus" },
    rule: { key: "escape", command: "layout.stopTurn", when: "!terminalFocus" },
  },
];

const TAB_POSITIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * Defaults of an older build that a saved keybindings file still holds. The server changes each
 * one once, where the file has it unchanged. Null: the key has no pane command any more.
 */
export const PANE_REPLACED_KEYBINDINGS: ReadonlyArray<{
  readonly id: string;
  readonly old: KeybindingRule;
  readonly next: KeybindingRule | null;
}> = [
  {
    id: "fork:replace:cmd+c",
    old: { key: "cmd+c", command: "layout.splitRight", when: "!terminalFocus" },
    next: { key: "mod+d", command: "layout.splitRight", when: "!terminalFocus" },
  },
  {
    id: "fork:replace:mod+d:terminal",
    old: { key: "mod+d", command: "layout.closePaneNow", when: "terminalFocus" },
    next: null,
  },
  {
    id: "fork:replace:mod+d",
    old: { key: "mod+d", command: "layout.closePaneNow", when: "!terminalFocus" },
    next: null,
  },
  {
    id: "fork:replace:alt+tab",
    old: { key: "alt+tab", command: "thread.next" },
    next: { key: "alt+tab", command: "layout.nextTab" },
  },
  {
    id: "fork:replace:alt+shift+tab",
    old: { key: "alt+shift+tab", command: "thread.previous" },
    next: { key: "alt+shift+tab", command: "layout.previousTab" },
  },
  // Else the even-panes key conflicts with the rule in the file, and does not arrive.
  {
    id: "fork:replace:mod+shift+e",
    old: { key: "mod+shift+e", command: "composer.effort", when: "!terminalFocus" },
    next: { key: "mod+shift+y", command: "composer.effort", when: "!terminalFocus" },
  },
  // Cmd+1 to Cmd+9 select a tab and Option+1 to Option+9 a thread of the sidebar (2026-12-15).
  ...TAB_POSITIONS.flatMap((position) => [
    {
      id: `fork:swap:thread.jump.${position}`,
      old: {
        key: `mod+${position}`,
        command: `thread.jump.${position}` as const,
        when: "!modelPickerOpen && isDesktop",
      },
      next: {
        key: `alt+${position}`,
        command: `thread.jump.${position}` as const,
        when: "!modelPickerOpen && isDesktop",
      },
    },
    {
      id: `fork:swap:layout.tab.jump.${position}`,
      old: {
        key: `alt+${position}`,
        command: `layout.tab.jump.${position}` as const,
        when: "paneMultiTab && !modelPickerOpen",
      },
      next: {
        key: `mod+${position}`,
        command: `layout.tab.jump.${position}` as const,
        when: "paneMultiTab && !modelPickerOpen",
      },
    },
  ]),
];

/** The rules with each pending change applied, or the same list when none applies. */
export function replaceOldPaneKeybindings(
  rules: ReadonlyArray<KeybindingRule>,
  appliedIds: ReadonlySet<string>,
  isSameRule: (left: KeybindingRule, right: KeybindingRule) => boolean,
): ReadonlyArray<KeybindingRule> {
  const pending = PANE_REPLACED_KEYBINDINGS.filter(({ id }) => !appliedIds.has(id));
  const next = rules.flatMap((rule) => {
    const change = pending.find(({ old }) => isSameRule(rule, old));
    if (change === undefined) return [rule];
    return change.next === null ? [] : [change.next];
  });
  return next.length === rules.length && next.every((rule, index) => rule === rules[index])
    ? rules
    : next;
}

/**
 * Fork-owned: the default keys of the Tutor3 fork, appended as the last defaults. The
 * `paneMultiPane` and `paneMultiTab` conditions are supplied only by the fork's own key handler,
 * so a rule that carries one never resolves in a stock handler and the stock key keeps working.
 */
export const PANE_DEFAULT_KEYBINDINGS: ReadonlyArray<KeybindingRule> = [
  // The stock keys of these commands are the split, new-tab and even-panes keys below.
  { key: "mod+alt+g", command: "diff.toggle", when: "!terminalFocus" },
  { key: "mod+shift+u", command: "composer.dictation", when: "!terminalFocus" },
  { key: "mod+alt+t", command: "rightPanel.new", when: "rightPanelOpen && !terminalFocus" },
  { key: "mod+shift+y", command: "composer.effort", when: "!terminalFocus" },
  // With terminal focus both split keys split the terminal, as in stock.
  { key: "mod+d", command: "layout.splitRight", when: "!terminalFocus" },
  { key: "mod+shift+d", command: "layout.splitDown", when: "!terminalFocus" },
  { key: "mod+w", command: "layout.closePane", when: "paneMultiPane || paneMultiTab" },
  { key: "mod+shift+w", command: "layout.closePaneNow", when: "paneMultiPane || paneMultiTab" },
  { key: "mod+t", command: "layout.newTab" },
  { key: "mod+alt+w", command: "layout.closeTab", when: "paneMultiTab" },
  { key: "mod+,", command: "layout.renameTab" },
  { key: "mod+g", command: "layout.setCategory", when: "!terminalFocus" },
  { key: "ctrl+shift+tab", command: "layout.previousTab", when: "paneMultiTab" },
  { key: "ctrl+tab", command: "layout.nextTab", when: "paneMultiTab" },
  { key: "mod+alt+arrowleft", command: "layout.previousTab", when: "paneMultiTab" },
  { key: "mod+alt+arrowright", command: "layout.nextTab", when: "paneMultiTab" },
  // No condition: with one tab the key must not move the DOM focus instead. The last rule of a
  // command supplies its label.
  { key: "alt+shift+tab", command: "layout.previousTab" },
  { key: "alt+tab", command: "layout.nextTab" },
  // The ninth key selects the last tab.
  ...TAB_POSITIONS.map((position) => ({
    key: `mod+${position}`,
    command: `layout.tab.jump.${position}` as const,
    when: "paneMultiTab && !modelPickerOpen",
  })),
  // After the tab keys: with two or more panes these step through the panes, and in a tab of one
  // pane the same keys step through the tabs.
  ...PANE_LATE_DEFAULT_KEYBINDINGS.map((late) => late.rule),
  { key: "ctrl+shift+tab", command: "layout.previousPane", when: "paneMultiPane" },
  { key: "ctrl+tab", command: "layout.nextPane", when: "paneMultiPane" },
  { key: "alt+z", command: "layout.toggleZoom", when: "paneMultiPane" },
  // With one pane these keys stay the stock back and forward.
  { key: "mod+[", command: "layout.movePanePrevious", when: "paneMultiPane && !terminalFocus" },
  { key: "mod+]", command: "layout.movePaneNext", when: "paneMultiPane && !terminalFocus" },
  { key: "mod+shift+e", command: "layout.evenPanes", when: "!terminalFocus" },
  {
    key: "mod+shift+space",
    command: "layout.cycleLayout",
    when: "paneMultiPane && !terminalFocus",
  },
  { key: "mod+shift+1", command: "layout.paneToNewTab", when: "paneMultiPane && !terminalFocus" },
  // After the tab keys: where mod is Ctrl, both sets share a chord and a pane move wins.
  { key: "ctrl+alt+arrowleft", command: "layout.focusLeft", when: "paneMultiPane" },
  { key: "ctrl+alt+arrowright", command: "layout.focusRight", when: "paneMultiPane" },
  { key: "ctrl+alt+arrowup", command: "layout.focusUp", when: "paneMultiPane" },
  { key: "ctrl+alt+arrowdown", command: "layout.focusDown", when: "paneMultiPane" },
  // The stock "scroll to end" button as a key, for the chat of the focused pane. In a text field
  // the key keeps its native meaning (caret to the end of the text) until the caret is there.
  { key: "mod+arrowdown", command: "layout.scrollToEnd", when: "!terminalFocus" },
  // A literal Ctrl, so Cmd+C stays copy on macOS. Where mod is Ctrl the chord is the copy key:
  // the fork's key handler takes it only while a turn runs and no text is selected.
  { key: "ctrl+c", command: "layout.stopTurn", when: "!terminalFocus" },
  // The caret goes to the chat input of the focused pane. Stock has `preview.focusUrl` on this
  // chord with `previewFocus`. The opposite condition keeps that rule alive: in a stock handler,
  // in the labels and in the keys that the desktop app forwards from a preview page.
  { key: "mod+l", command: "layout.focusInput", when: "!previewFocus" },
  // Cmd+Shift+2, the key of "@" (Cmd+Shift+1 moves a pane to its own tab): the chord reads the
  // key's place, so it is Shift+2 on any layout. The usage page keeps the stock week key on it.
  {
    key: "mod+shift+2",
    command: "layout.togglePassageNumbers",
    when: "!terminalFocus && !usagePageOpen",
  },
  // The chat of the focused pane scrolls to the user message before or after the place that
  // shows. "Previous" loads older turns when no earlier message is loaded.
  { key: "mod+pageup", command: "layout.previousMessage", when: "!terminalFocus" },
  { key: "mod+pagedown", command: "layout.nextMessage", when: "!terminalFocus" },
];
