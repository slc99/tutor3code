import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import { createContext, use, useState, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { ComposerSurface } from "../components/chat/ComposerSurface";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { useFormattingLocale } from "../i18n/I18nProvider";
import { formatContextWindowTokens } from "../lib/contextWindow";
import { cn } from "../lib/utils";
import { useReadoutSettingsStore } from "./readoutSettings";
import "./minimalComposer.css";

/** The element of the strip that holds the model control, or null where the stock row holds it. */
const StripSlotContext = createContext<HTMLElement | null>(null);
/** Null where the strip holds nothing of the composer. */
const AttachStripSlotContext = createContext<((element: HTMLElement | null) => void) | null>(null);
const ContextWindowContext = createContext<ContextWindowSnapshot | null>(null);

/** Setting "Minimal input". A phone keeps the stock row: it has no keys for send and dictation. */
/**
 * Tutor3 never offers "Compact" under the input, whatever the setting "Idle compaction" says: a send
 * on a thread back from a pause keeps its whole history, and only /compact compacts.
 */
export const COMPOSER_OFFERS_COMPACTION = false;

export function useMinimalComposerEnabled(): boolean {
  const enabled = useReadoutSettingsStore((settings) => settings.minimalComposer);
  return !useMediaQuery("(max-width: 639px)") && enabled;
}

/** The stock composer shell, and the place where the composer and the strip under it meet. */
export function MinimalComposerShell({
  contextWindow,
  ...props
}: ComponentProps<typeof ComposerSurface.Shell> & {
  readonly contextWindow: ContextWindowSnapshot | null;
}) {
  const enabled = useMinimalComposerEnabled();
  const [slot, attachSlot] = useState<HTMLElement | null>(null);
  return (
    <AttachStripSlotContext value={enabled ? attachSlot : null}>
      <ContextWindowContext value={contextWindow}>
        <StripSlotContext value={enabled ? slot : null}>
          <ComposerSurface.Shell
            {...props}
            data-cli-composer={enabled && slot !== null ? "" : undefined}
          />
        </StripSlotContext>
      </ContextWindowContext>
    </AttachStripSlotContext>
  );
}

/** What the strip shows first, as the status line of the Claude CLI: "23% · Opus 5.5 High". */
export function ComposerStripSlot() {
  const attachSlot = use(AttachStripSlotContext);
  const contextWindow = use(ContextWindowContext);
  if (attachSlot === null) return null;
  return (
    <div data-composer-strip-model className="flex min-w-0 shrink-0 items-center gap-1">
      {contextWindow === null ? null : (
        <>
          <ContextUsed usage={contextWindow} />
          <span aria-hidden>·</span>
        </>
      )}
      <div ref={attachSlot} className="flex min-w-0 items-center" />
    </div>
  );
}

/** Null when the provider reports no limit, where only a token count is known. */
export function contextUsedPercent(
  usage: Pick<ContextWindowSnapshot, "maxTokens" | "usedPercentage">,
): number | null {
  if (usage.maxTokens == null || usage.maxTokens <= 0 || usage.usedPercentage === null) return null;
  return Math.round(Math.max(0, Math.min(100, usage.usedPercentage)));
}

function ContextUsed({ usage }: { usage: ContextWindowSnapshot }) {
  const locale = useFormattingLocale();
  const percent = contextUsedPercent(usage);
  const tokens = formatContextWindowTokens(usage.usedTokens, locale);
  const label =
    percent === null || usage.maxTokens == null
      ? `Context: ${tokens} tokens used`
      : `Context: ${percent}% used (${tokens} of ${formatContextWindowTokens(usage.maxTokens, locale)})`;
  return (
    <SharedTooltipTrigger
      render={
        <span
          role="status"
          aria-label={label}
          data-composer-context-used
          // The limits of the user's Claude CLI status line.
          className={cn(
            "shrink-0 tabular-nums",
            percent !== null && percent >= 50 && "text-warning-foreground",
            percent !== null && percent >= 80 && "text-destructive-foreground",
          )}
        />
      }
      label={label}
      side="top"
    >
      {percent === null ? tokens : `${percent}%`}
    </SharedTooltipTrigger>
  );
}

/** Puts the composer's controls in the strip, or leaves them in the row of the composer. */
export function ComposerControlsPlace({ children }: { children: ReactNode }) {
  const slot = use(StripSlotContext);
  return slot === null ? children : createPortal(children, slot);
}

/** True while the strip holds the model control, so the row of the composer has no job of its own. */
export function useComposerRowFree(): boolean {
  return use(StripSlotContext) !== null;
}
