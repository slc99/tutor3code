import { EnvironmentResourcesReadout } from "./EnvironmentResourcesReadout";
import { SidebarArcade } from "./SidebarArcade";
import { SidebarClock } from "./SidebarClock";
import { SidebarUsageLine } from "./SidebarUsageMeter";
import "./sidebarStatus.css";

/** What the fork adds to the sidebar footer, above the stock utility menu. */
export function ForkSidebarFooter() {
  return (
    <>
      <SidebarArcade />
      <div data-sidebar-status className="mx-0.5 min-w-0">
        <div>
          <EnvironmentResourcesReadout />
          <SidebarUsageLine />
          <SidebarClock />
        </div>
      </div>
    </>
  );
}
