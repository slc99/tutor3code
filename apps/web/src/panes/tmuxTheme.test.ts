import { expect, it } from "vite-plus/test";

import { parseThemeFile, serializeThemeFile } from "../themePalette";
import { TMUX_THEME } from "./tmuxTheme";

it("the stock theme parser keeps the tmux theme", () => {
  const parsed = parseThemeFile(JSON.parse(serializeThemeFile(TMUX_THEME)));
  expect(parsed).toMatchObject({ id: TMUX_THEME.id, appearance: "dark" });
  expect(Object.keys(parsed.colors).toSorted()).toEqual(Object.keys(TMUX_THEME.colors).toSorted());
  expect(parseThemeFile(JSON.parse(serializeThemeFile(parsed)))).toEqual(parsed);
});
