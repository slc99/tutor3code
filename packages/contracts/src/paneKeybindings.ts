// Fork-owned: the pane and tab commands of the Tutor3 fork. Stock servers do not know them.
export const PANE_KEYBINDING_COMMANDS = [
  "layout.splitRight",
  "layout.splitDown",
  "layout.focusLeft",
  "layout.focusRight",
  "layout.focusUp",
  "layout.focusDown",
  // Step through the panes of the active tab in reading order, and around at the ends.
  "layout.nextPane",
  "layout.previousPane",
  // The focused pane changes places with the next or previous pane in reading order, around at the
  // ends. It keeps the focus and takes the size of the place it moves to.
  "layout.movePaneNext",
  "layout.movePanePrevious",
  // The focused pane fills its tab, and the same key shows every pane again.
  "layout.toggleZoom",
  // Gives each pane of the tab, and the right panel beside a chat, an equal share.
  "layout.evenPanes",
  "layout.cycleLayout",
  "layout.paneToNewTab",
  "layout.closePane",
  "layout.closePaneNow",
  "layout.newTab",
  "layout.closeTab",
  "layout.nextTab",
  "layout.previousTab",
  // Edits the name of the active tab in the tab bar.
  "layout.renameTab",
  // Opens the list of categories for the thread of the focused pane.
  "layout.setCategory",
  "layout.tab.jump.1",
  "layout.tab.jump.2",
  "layout.tab.jump.3",
  "layout.tab.jump.4",
  "layout.tab.jump.5",
  "layout.tab.jump.6",
  "layout.tab.jump.7",
  "layout.tab.jump.8",
  "layout.tab.jump.9",
  // Not a pane or tab command, but it takes the same path: the fork's key handler resolves it,
  // and a stock server does not know it.
  "layout.scrollToEnd",
  // Stops the running turn of the focused pane's chat, and takes back a message that was sent a
  // moment ago. The stock command `thread.stop` has no default key and takes nothing back.
  "layout.stopTurn",
  // Puts the caret in the chat input of the focused pane, from any place in the window. Stock
  // has no command for it.
  "layout.focusInput",
  // Scroll the chat of the focused pane to the user message before or after the place that
  // shows. The stock minimap has the two actions as buttons, with no key.
  "layout.previousMessage",
  "layout.nextMessage",
  // Shows or hides the passage numbers in the margin of replies (setting passageNumbers).
  "layout.togglePassageNumbers",
  // Retired, and does nothing. A keybindings file that an older build saved names it, and a file
  // with an unknown command gets a warning and no new defaults.
  "layout.toggleMusic",
] as const;
