import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts";
import { Fragment, useEffect, useState } from "react";

import { Tooltip, TooltipPopup, TooltipTrigger } from "../components/ui/tooltip";
import { useComposerDraftStore } from "../composerDraftStore";
import { useThreadRouteTarget } from "../hooks/useThreadRouteTarget";
import { cn } from "../lib/utils";
import {
  useConnectedEnvironmentIds,
  useEnvironment,
  usePrimaryEnvironmentId,
} from "../state/environments";
import { hostEnvironmentIdAtom } from "../state/primaryEnvironment";
import { useEnvironmentQuery } from "../state/query";
import {
  describeEnvironmentResources,
  ENVIRONMENT_RESOURCES_REFRESH_MS,
  isLocalDiskEnvironment,
  pickDiskSpace,
  pickReadoutEnvironment,
  type DiskSpace,
} from "./environmentResources";
import { environmentResourcesQuery } from "./environmentResourcesQuery";
import { localDiskSpaceReader } from "./localDiskSpace";
import { useReadoutSettingsStore } from "./readoutSettings";

/** The focused pane is the route, so the route names the thread that has focus. */
function useFocusedEnvironmentId(): EnvironmentId | null {
  const target = useThreadRouteTarget();
  const draftId = target?.kind === "draft" ? target.draftId : null;
  const draftEnvironmentId = useComposerDraftStore((store) =>
    draftId === null ? null : (store.getDraftSession(draftId)?.environmentId ?? null),
  );
  return target?.kind === "server" ? target.threadRef.environmentId : draftEnvironmentId;
}

/** Reads on a timer while the window shows, and one time when a hidden window shows again. */
function runWhileVisible(read: () => void): () => void {
  const timer = window.setInterval(() => {
    if (!document.hidden) read();
  }, ENVIRONMENT_RESOURCES_REFRESH_MS);
  const onVisibilityChange = () => {
    if (!document.hidden) read();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
}

/** The disk of the app's own machine. Null in a browser, and for every other machine. */
function useLocalDiskSpace(enabled: boolean): DiskSpace | null {
  const [disk, setDisk] = useState<DiskSpace | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the disk of this machine from the Electron main process, now and on a timer
  useEffect(() => {
    const readDisk = enabled ? localDiskSpaceReader() : null;
    if (readDisk === null) return;
    let current = true;
    const read = () =>
      void readDisk()
        .then((next) => {
          if (current) setDisk(next);
        })
        .catch(() => {});
    read();
    const stop = runWhileVisible(read);
    return () => {
      current = false;
      stop();
    };
  }, [enabled]);
  return enabled ? disk : null;
}

function EnvironmentResourcesRow({ environmentId }: { environmentId: EnvironmentId }) {
  const environment = useEnvironment(environmentId);
  // Stock asks for the same sample to pick a machine for a new thread, and shows it nowhere.
  const { data: sample, refresh } = useEnvironmentQuery(
    environmentResourcesQuery({ environmentId, input: {} }),
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the query has no refresh interval, so a timer and the window's return to view ask the environment again
  useEffect(() => runWhileVisible(refresh), [refresh]);
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const hostEnvironmentId = useAtomValue(hostEnvironmentIdAtom);
  const localDisk = useLocalDiskSpace(
    isLocalDiskEnvironment({
      environmentId,
      hasDiskReader: localDiskSpaceReader() !== null,
      primaryEnvironmentId,
      hostEnvironmentId,
    }),
  );
  const disk = pickDiskSpace(localDisk, sample);
  const label = environment?.label ?? environmentId;
  const view = describeEnvironmentResources({ label, sample, disk });
  const parts = [
    { text: view.cpuText, low: false },
    { text: view.memoryText, low: view.memoryLow },
    { text: view.diskText, low: true },
  ].filter((part) => part.text !== null);
  if (parts.length === 0) return null;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div
            role="img"
            aria-label={view.description}
            data-environment-resources-row={environmentId}
            className="min-w-0"
          />
        }
      >
        {parts.map((part, index) => (
          <Fragment key={part.text}>
            {index > 0 ? ", " : null}
            <span
              data-low={part.low || undefined}
              className={cn(part.low && "text-warning-foreground")}
            >
              {part.text}
            </span>
          </Fragment>
        ))}
      </TooltipTrigger>
      <TooltipPopup side="top">{view.description}</TooltipPopup>
    </Tooltip>
  );
}

function FocusedEnvironmentResources() {
  const focused = useFocusedEnvironmentId();
  // A page with no thread, such as Settings, keeps the machine of the thread before it.
  const [lastFocused, setLastFocused] = useState(focused);
  if (focused !== null && focused !== lastFocused) setLastFocused(focused);
  const environmentId = pickReadoutEnvironment(
    useConnectedEnvironmentIds(),
    focused ?? lastFocused,
  );
  if (environmentId === null) return null;
  return (
    <div
      data-environment-resources
      className="min-w-0 text-2xs text-muted-foreground tabular-nums empty:hidden"
    >
      <EnvironmentResourcesRow key={environmentId} environmentId={environmentId} />
    </div>
  );
}

/** CPU, memory and a full disk of the focused thread's machine, in the sidebar footer, as "CPU07%, Mem09%". */
export function EnvironmentResourcesReadout() {
  const enabled = useReadoutSettingsStore((settings) => settings.showEnvironmentResources);
  return enabled ? <FocusedEnvironmentResources /> : null;
}
