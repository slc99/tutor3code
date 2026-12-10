import type * as Electron from "electron";

/**
 * Fork-owned. On a Mac, Option+` starts an accent in a text field, and the field then holds the
 * next keys. A menu takes the key before the field sees it. The client has a second way for the
 * case that the key still arrives there (paneAccentKey.ts).
 */
export function paneMenuItems(
  platform: string,
  dispatch: (action: string) => void,
): ReadonlyArray<Electron.MenuItemConstructorOptions> {
  if (platform !== "darwin") return [];
  return [
    {
      label: "Next Pane",
      accelerator: "Alt+`",
      click: () => dispatch("layout.nextPane"),
    },
    {
      label: "Previous Pane",
      accelerator: "Alt+Shift+`",
      click: () => dispatch("layout.previousPane"),
    },
    { type: "separator" },
  ];
}
