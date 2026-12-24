import { useEffect, useState } from "react";

import { useReadoutSettingsStore } from "./readoutSettings";

const MINUTE_MS = 60_000;
/** The clock of the user's tmux bar: "4:05 PM" in Eastern time, whatever the time zone of the client. */
const CLOCK_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  minute: "2-digit",
});

export function formatSidebarClock(now: number): string {
  // Intl puts a narrow no-break space before "PM".
  return CLOCK_FORMAT.format(now).replace(/\s/g, " ");
}

function Clock() {
  const [now, setNow] = useState(() => Date.now());
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- advances the clock when the minute changes, and when a window whose timers slept shows again
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      window.clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      timer = window.setTimeout(tick, MINUTE_MS - (current % MINUTE_MS));
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return (
    <time
      data-sidebar-clock
      className="shrink-0 whitespace-nowrap text-2xs text-sidebar-muted-foreground tabular-nums"
    >
      {formatSidebarClock(now)}
    </time>
  );
}

/** The last part of the status line. It shows with the CPU and the memory. */
export function SidebarClock() {
  const enabled = useReadoutSettingsStore((settings) => settings.showEnvironmentResources);
  return enabled ? <Clock /> : null;
}
