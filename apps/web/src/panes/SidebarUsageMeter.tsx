import { useAtomValue } from "@effect/atom-react";
import { normalizeProviderAccentColor } from "@t3tools/client-runtime/state/provider-instance-display";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRightIcon, RotateCwIcon } from "lucide-react";
import { memo, useEffect, useState } from "react";

import { ProviderInstanceIcon, providerTextColor } from "../components/chat/ProviderInstanceIcon";
import { ClaudeAI, type Icon, OpenAI } from "../components/Icons";
import { Button } from "../components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { useSidebar } from "../components/ui/sidebar";
import { cn } from "../lib/utils";
import { environmentPresentations } from "../state/presentation";
import { useReadoutSettingsStore } from "./readoutSettings";
import {
  buildSidebarUsageSummary,
  highestQuota,
  formatUpdatedAgo,
  type SidebarUsageAccount,
  type SidebarUsagePace,
  type SidebarUsageWindow,
} from "./sidebarUsage";

const CLOCK_TICK_MS = 60_000;

/** Marks drawn in one color, which can take an account's color in place of the brand's. */
const SINGLE_COLOR_MARKS: Readonly<Record<string, Icon>> = {
  claudeAgent: ClaudeAI,
  codex: OpenAI,
};

function accountName(account: SidebarUsageAccount): string {
  return account.accountLabel
    ? `${account.providerLabel} ${account.accountLabel}`
    : account.providerLabel;
}

/** What a bar shows, in words: "64% used · 83% elapsed · resets in 1d 4h". */
function windowReading(window: SidebarUsageWindow): string {
  return [
    `${window.usedPercent}% used`,
    window.elapsedPercent === null ? null : `${window.elapsedPercent}% elapsed`,
    window.resetsInPhrase,
  ]
    .filter((part) => part !== null)
    .join(" · ");
}

/**
 * An account's provider mark in the account's own color, so that several accounts of one provider
 * tell apart at a glance: the shape says which provider, the color says which account. The header
 * and the popover draw the same mark, which makes the popover the header's legend.
 */
function AccountMark({
  account,
  onBackdrop = false,
  className,
}: {
  readonly account: SidebarUsageAccount;
  readonly onBackdrop?: boolean;
  readonly className?: string;
}) {
  const accent = normalizeProviderAccentColor(account.accentColor);
  const Mark = SINGLE_COLOR_MARKS[account.driver];
  if (Mark) {
    // Over a stage backdrop only white is sure to read, so there the order tells accounts apart.
    const color = onBackdrop
      ? { className: "text-white" }
      : accent
        ? { style: { color: accent } }
        : providerTextColor(account.driver);
    return (
      <span
        aria-hidden="true"
        data-usage-account-mark
        className={cn("inline-flex shrink-0", color.className, className)}
        style={color.style}
      >
        <Mark className="size-full fill-current" />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      data-usage-account-mark
      className={cn("relative inline-flex shrink-0", className)}
    >
      <ProviderInstanceIcon
        driverKind={account.driver}
        displayName={accountName(account)}
        showBadge={false}
        className="size-full"
        iconClassName="size-full"
      />
      {accent ? (
        <span
          className="absolute -right-px -bottom-px size-[38%] rounded-full"
          style={{ backgroundColor: accent }}
        />
      ) : null}
    </span>
  );
}

function paceFillClass(pace: SidebarUsagePace): string {
  if (pace === "over") return "bg-destructive";
  if (pace === "ok") return "bg-success";
  return "bg-primary";
}

/**
 * A quota bar: the fill is the share used, the tick is the share of the window's time that has
 * passed. A fill short of the tick is within pace (green); a fill past it is over pace (red).
 */
function PaceBar({
  window,
  size,
  onBackdrop = false,
}: {
  readonly window: SidebarUsageWindow;
  /** Track height: 6px for a popover row, 4px for a scoped row or a header row, 3px when tight. */
  readonly size: "row" | "slim" | "hairline";
  readonly onBackdrop?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative min-w-0 rounded-full",
        size === "row" ? "h-1.5" : size === "slim" ? "h-1" : "h-0.75",
        onBackdrop ? "bg-white/25" : "bg-foreground/10 dark:bg-foreground/14",
      )}
    >
      {window.usedPercent > 0 ? (
        <div
          className={cn(
            "absolute inset-y-0 left-0 rounded-full",
            // Never narrower than the track is tall, so 1% is a dot and not a sliver.
            size === "row" ? "min-w-1.5" : size === "slim" ? "min-w-1" : "min-w-0.75",
            paceFillClass(window.pace),
          )}
          style={{ width: `${window.usedPercent}%` }}
        />
      ) : null}
      {window.elapsedPercent !== null ? (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute -translate-x-1/2",
            size === "row"
              ? "-inset-y-0.5 w-0.5 rounded-xs ring-1 ring-popover"
              : "-inset-y-px w-px",
            onBackdrop ? "bg-white" : "bg-foreground",
          )}
          // Held inside the track, so the tick of a window that just began or is about to end still shows.
          style={{ left: `clamp(1px, ${window.elapsedPercent}%, calc(100% - 1px))` }}
        />
      ) : null}
    </div>
  );
}

function PopoverWindowRow({
  window,
  parent,
}: {
  readonly window: SidebarUsageWindow;
  readonly parent: SidebarUsageWindow | undefined;
}) {
  const scoped = parent !== undefined;
  // A scoped window almost always resets with the window it narrows; say it once.
  const resetsIn = scoped && window.resetsIn === parent.resetsIn ? null : window.resetsIn;
  return (
    <SharedTooltipTrigger
      side="top"
      label={windowReading(window)}
      render={
        <div
          data-sidebar-usage-window={window.id}
          className={cn(
            "col-span-4 col-start-2 grid grid-cols-subgrid items-center tabular-nums",
            scoped ? "h-4" : "h-5",
          )}
        />
      }
    >
      <span
        className={cn(
          "max-w-28 truncate text-2xs leading-none",
          scoped ? "text-muted-foreground" : "font-medium text-foreground",
        )}
      >
        {window.label}
      </span>
      <PaceBar window={window} size={scoped ? "slim" : "row"} />
      <span
        className={cn(
          "text-right text-2xs leading-none",
          window.pace === "over"
            ? "font-semibold text-destructive"
            : scoped
              ? "text-muted-foreground"
              : "font-semibold text-foreground",
        )}
      >
        {window.usedPercent}%
      </span>
      {resetsIn ? (
        <span className="flex items-center justify-end gap-0.75 text-3xs leading-none text-muted-foreground">
          <RotateCwIcon aria-hidden="true" className="size-2.25 opacity-70" strokeWidth={2.5} />
          {resetsIn}
        </span>
      ) : (
        <span />
      )}
    </SharedTooltipTrigger>
  );
}

function PopoverAccount({ account }: { readonly account: SidebarUsageAccount }) {
  return (
    <section
      data-sidebar-usage-account={account.key}
      aria-label={accountName(account)}
      className="col-span-full grid grid-cols-subgrid gap-y-0.5 border-border/60 py-2.5 not-first:border-t first:pt-1"
    >
      <AccountMark account={account} className="mt-px size-3.5" />
      <div className="col-span-4 flex min-w-0 flex-col pb-1">
        <div className="truncate text-xs leading-4">
          <span className="font-semibold text-foreground">{account.providerLabel}</span>
          {account.accountLabel ? (
            <span className="text-muted-foreground"> {account.accountLabel}</span>
          ) : null}
        </div>
        {account.detail ? (
          <div className="truncate text-3xs leading-3.5 text-muted-foreground/80">
            {account.detail}
          </div>
        ) : null}
      </div>
      {account.windows.map((window) => (
        <PopoverWindowRow
          key={window.id}
          window={window}
          parent={account.windows.find((candidate) => candidate.id === window.parentId)}
        />
      ))}
    </section>
  );
}

/** The limits of the user's tmux bar: the line turns amber, then red. */
function quotaTone(usedPercent: number): string | undefined {
  if (usedPercent >= 90) return "text-destructive-foreground";
  return usedPercent >= 70 ? "text-warning-foreground" : undefined;
}

/**
 * The highest quota use as text in the sidebar footer ("3d95%"), with a breakdown of every window
 * and account in a popover on click. Hides when no connected environment reports usage limits.
 */
export const SidebarUsageLine = memo(function SidebarUsageLine() {
  const enabled = useReadoutSettingsStore((settings) => settings.showSidebarUsage);
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebar();
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- advances relative reset countdowns and elapsed pace ticks once per minute while visible
  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      if (!document.hidden) setNow(Date.now());
    };
    const timer = window.setInterval(tick, CLOCK_TICK_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [enabled]);

  if (!enabled) return null;

  const summary = buildSidebarUsageSummary(presentations, now);
  const highest = highestQuota(summary.accounts);
  if (highest === null) return null;

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) setNow(Date.now());
        setOpen(nextOpen);
      }}
    >
      <PopoverTrigger
        render={
          <button
            type="button"
            data-sidebar-usage-trigger="true"
            aria-label={`Highest usage ${highest.text}`}
            className={cn(
              "shrink-0 cursor-pointer text-2xs text-muted-foreground tabular-nums outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              quotaTone(highest.usedPercent),
            )}
          />
        }
      >
        {highest.text}
      </PopoverTrigger>
      <PopoverPopup
        width="md"
        side="top"
        align="start"
        sideOffset={6}
        padding="compact"
        data-sidebar-usage-popover="true"
      >
        <div className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] gap-x-2">
          {summary.accounts.map((account) => (
            <PopoverAccount key={account.key} account={account} />
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-border/60 pt-1.5 text-2xs text-muted-foreground">
          <span>{formatUpdatedAgo(summary.latestCheckedAtMs, now)}</span>
          <Button
            variant="ghost"
            size="xs"
            className="-mr-1.5"
            onClick={() => {
              setOpen(false);
              if (isMobile) setOpenMobile(false);
              void navigate({ to: "/usage" });
            }}
          >
            Full usage
            <ArrowRightIcon />
          </Button>
        </div>
      </PopoverPopup>
    </Popover>
  );
});
