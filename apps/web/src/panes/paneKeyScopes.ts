import type { AnyRouter } from "@tanstack/react-router";

import { isCommandPaletteOpen } from "../commandPaletteBus";
import { isPreviewFocused } from "../lib/previewFocus";
import { isTerminalFocused } from "../lib/terminalFocus";
import { isModelPickerOpen } from "../modelPickerVisibility";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { registerCommands, registerMenuAction } from "../shortcuts/dispatcher";
import { primaryServerKeybindingsAtom } from "../state/server";
import { holdAccent } from "./paneAccentKey";
import { useCategoryPicker } from "./categoryPickerState";
import { runPaneCommand } from "./paneActions";
import {
  caretInFocusedComposer,
  focusedComposerShown,
  isBrowserPreviewFocused,
  isFloatingLayerOpen,
  returnFocusToFocusedPane,
} from "./paneFocusInput";
import { handleBubbleKey, handleCaptureKey, handleEscape, type PaneKeyDeps } from "./paneKeys";
import { focusedMessageJumpAvailable } from "./paneMessageJump";
import { isForwardedCommandActive, PREVIEW_FORWARDED_PANE_COMMANDS } from "./previewPaneKeys";
import { readTextFocus, scrollKeyStaysInText } from "./paneScrollToEnd";
import { focusedTurnStoppable, isTextSelected } from "./paneStopTurn";
import { usePaneStore } from "./paneStore";
import { getActiveTab, leafCount } from "./paneTree";

const KEYBOARD_OWNER_SELECTOR = '[data-keybinding-capture], [role="alertdialog"]';
// Stock regions outside the right panel that hold a widget with its own Ctrl+C: the floating
// preview, the remote browser page, and a dialog (it can show the spreadsheet viewer or the
// source preview). Their selection is no selection of the document.
const RIGHT_PANEL_SELECTOR = "[data-preview-panel-mode]";
const OWN_COPY_KEY_SELECTOR =
  '[data-preview-mini-player], [data-server-browser-surface], [role="dialog"]';

/**
 * Registers the pane keys on the stock dispatcher. Its window capture listener exists from
 * startup, so the capture scope runs before the chat view's own window listener.
 */
export function registerPaneKeyScopes(router: AnyRouter): () => void {
  const deps: PaneKeyDeps = {
    keybindings: () => appAtomRegistry.get(primaryServerKeybindingsAtom),
    state: () => {
      const { layout } = usePaneStore.getState();
      return {
        paneCount: leafCount(getActiveTab(layout)),
        tabCount: layout.tabs.length,
        terminalFocus: isTerminalFocused(),
        modelPickerOpen: isModelPickerOpen(),
        caretBeforeTextEnd: () => scrollKeyStaysInText(readTextFocus(document.activeElement)),
        turnStoppable: focusedTurnStoppable,
        textSelected: () => isTextSelected(),
        // Focus in a desktop preview page or anywhere in the shell of the right panel
        // (`[data-preview-panel-mode]`), side chat included: stock `isPreviewFocused` leaves out
        // the side chat since v0.1.13, and its composer keeps the key. The selector adds the
        // regions that show the same surfaces outside that shell.
        rightPanelFocus: () =>
          isPreviewFocused() ||
          document.activeElement?.closest(`${RIGHT_PANEL_SELECTOR}, ${OWN_COPY_KEY_SELECTOR}`) !=
            null,
        browserPreviewFocus: isBrowserPreviewFocused,
        floatingLayerOpen: isFloatingLayerOpen,
        composerShown: focusedComposerShown,
        caretInComposer: caretInFocusedComposer,
        messageJumpAvailable: focusedMessageJumpAvailable,
      };
    },
    suspended: (event) =>
      isCommandPaletteOpen() ||
      (event.target instanceof Element && event.target.closest(KEYBOARD_OWNER_SELECTOR) !== null),
    run: (command) => runPaneCommand(router, command),
    holdAccent: () => holdAccent(returnFocusToFocusedPane),
  };
  const disposeCapture = registerCommands(
    {},
    { capture: true, onKeyDown: (event) => handleCaptureKey(event, deps) },
  );
  const disposeBubble = registerCommands(
    {},
    { onKeyDown: (event) => handleBubbleKey(event, deps) },
  );
  const disposeEscape = registerCommands({}, { observe: (event) => handleEscape(event, deps) });
  // The pane and tab keys that a focused browser page or the Mac menu sends as menu actions.
  const disposeMenuActions = PREVIEW_FORWARDED_PANE_COMMANDS.map((command) =>
    registerMenuAction(command, () => {
      if (isCommandPaletteOpen() || useCategoryPicker.getState().threadId !== null) return;
      const { layout } = usePaneStore.getState();
      const shown = {
        multiPane: leafCount(getActiveTab(layout)) > 1,
        multiTab: layout.tabs.length > 1,
      };
      if (isForwardedCommandActive(command, shown)) deps.run(command);
    }),
  );
  return () => {
    disposeCapture();
    disposeBubble();
    disposeEscape();
    for (const dispose of disposeMenuActions) dispose();
  };
}
