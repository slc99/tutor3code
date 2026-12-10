import type { ThemeColors, ThemeDefinition } from "@t3tools/shared/themePalettes";

import { updateClientSettings } from "../hooks/useSettings";
import { refreshTheme, setAppearanceMode, setTheme } from "../hooks/useTheme";
import { getCustomThemes, installCustomTheme, updateCustomTheme } from "../themePalette";
import { tutorThemeSteps } from "./tutorTheme";
import "./tmuxTheme.css";

/** `tmuxTheme.css` styles the page under this id. */
const TMUX_THEME_ID = "claude-tmux";
/** Raise this number with every palette change, so that clients replace their stored copy. */
const TMUX_THEME_VERSION = 4;
/** The first version that turns the thin text of stock off. */
const THICK_TEXT_VERSION = 3;
const ADOPTED_STORAGE_KEY = "tutor3:tmux-theme-adopted:v1";

// The colors of the user's ~/.tmux.conf: the status bar, its tabs and the pane borders.
const BAR = "#1e1e2e";
const BAR_TEXT = "#cdd6f4";
const BAR_MUTED = "#a6adc8";
const PANE_BORDER = "#7c6f4f";
const GOLD = "#d79921";
// Ghostty's stock foreground, and a gray that stays readable in the mono font.
const TEXT = "#ffffff";
const TEXT_MUTED = "#adadad";
const BLACK = "#000000";
const RED = "#f38ba8";
const AMBER = "#f9e2af";
/** The two lines of the Claude CLI prompt. */
const PROMPT_LINE = "#888888";
const LINE = "#3a3a3a";
const RAISED = "#111111";

const TMUX_COLORS: ThemeColors = {
  canvas: BLACK,
  chrome: BAR,
  toolbar: BLACK,
  toolbarForeground: TEXT,
  toolbarBorder: LINE,
  toolbarControl: BLACK,
  toolbarControlForeground: TEXT,
  toolbarControlHover: "#262626",
  surface: BLACK,
  surfaceRaised: RAISED,
  surfaceOverlay: BAR,
  text: TEXT,
  textMuted: TEXT_MUTED,
  border: LINE,
  input: PROMPT_LINE,
  focus: GOLD,
  accent: GOLD,
  accentForeground: BAR,
  secondary: "#1c1c1c",
  secondaryForeground: TEXT,
  muted: "#1c1c1c",
  mutedForeground: TEXT_MUTED,
  placeholder: "#808080",
  secondaryLabel: TEXT_MUTED,
  iconMuted: TEXT_MUTED,
  error: RED,
  errorForeground: RED,
  errorSurface: "#3a1c26",
  warning: GOLD,
  warningForeground: AMBER,
  warningSurface: "#33290f",
  update: GOLD,
  updateForeground: GOLD,
  updateSurface: "#33290f",
  accentSurface: "#2a2a3c",
  accentSurfaceForeground: BAR_TEXT,
  messageSurface: "#303030",
  messageForeground: "#ffffff",
  messageAction: GOLD,
  messageActionForeground: BAR,
  messageActionHover: "#e5ab3c",
  codeBackground: RAISED,
  codeForeground: TEXT,
  searchMatchBackground: "#5a4310",
  searchMatchForeground: "#ffffff",
  searchMatchActiveBackground: GOLD,
  searchMatchActiveForeground: BAR,
  sidebar: BLACK,
  sidebarForeground: BAR_TEXT,
  sidebarMutedForeground: BAR_MUTED,
  sidebarControlSurface: "#1c1c1c",
  sidebarRowHover: "#1c1c1c",
  sidebarRowActive: "#2e2e2e",
  sidebarRowSelected: "#2e2e2e",
  sidebarBorder: PANE_BORDER,
  terminalBackground: BLACK,
  terminalForeground: TEXT,
  terminalCursor: TEXT,
  terminalSelection: "#444444",
  terminalScrollbar: LINE,
  terminalScrollbarHover: "#555555",
};

export const TMUX_THEME: ThemeDefinition = {
  id: TMUX_THEME_ID,
  label: "tmux",
  appearance: "dark",
  colors: TMUX_COLORS,
};

/** Makes the tmux theme the look of this client one time. A later choice of the user wins. */
export function adoptTmuxTheme(): void {
  if (typeof window === "undefined") return;
  try {
    const stored = Number.parseInt(window.localStorage.getItem(ADOPTED_STORAGE_KEY) ?? "", 10);
    const steps = tutorThemeSteps({
      adoptedVersion: Number.isNaN(stored) ? null : stored,
      currentVersion: TMUX_THEME_VERSION,
      installed: getCustomThemes().some((theme) => theme.id === TMUX_THEME_ID),
    });
    if (stored === TMUX_THEME_VERSION) return;
    if (steps.includes("install")) installCustomTheme(TMUX_THEME);
    if (steps.includes("update")) {
      updateCustomTheme(TMUX_THEME);
      refreshTheme();
    }
    // Both writes must succeed before the key records the adoption, so a failure tries again.
    if (steps.includes("selectDark") && !(setTheme(TMUX_THEME_ID) && setAppearanceMode("dark"))) {
      return;
    }
    // "Font smoothing" makes text thin on a Mac. Off is the look of Ghostty's `font-thicken`.
    if (Number.isNaN(stored) || stored < THICK_TEXT_VERSION) {
      void updateClientSettings({ fontSmoothing: false });
    }
    window.localStorage.setItem(ADOPTED_STORAGE_KEY, String(TMUX_THEME_VERSION));
  } catch (cause) {
    // Storage that is not available leaves the look as it is. The next start tries again.
    console.warn("The tmux theme was not adopted.", cause);
  }
}
