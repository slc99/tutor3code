import { useAtomValue } from "@effect/atom-react";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { XIcon } from "lucide-react";

import { Button } from "../components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../components/ui/tooltip";
import { shortcutLabelForCommand } from "../keybindings";
import { useRightPanelStore } from "../rightPanelStore";
import { primaryServerKeybindingsAtom } from "../state/server";

/**
 * The last control of the side panel's tab row. It closes the side panel only; the thread and
 * its pane stay (Cmd+W closes a pane).
 */
export function SidePanelCloseButton({ threadRef }: { threadRef: ScopedThreadRef }) {
  const shortcutLabel = shortcutLabelForCommand(
    useAtomValue(primaryServerKeybindingsAtom),
    "rightPanel.toggle",
  );
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Close side panel"
            data-side-panel-close
            onClick={() => useRightPanelStore.getState().close(threadRef)}
          />
        }
      >
        <XIcon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipPopup side="bottom">
        Close side panel{shortcutLabel ? ` · ${shortcutLabel}` : null}
      </TooltipPopup>
    </Tooltip>
  );
}
