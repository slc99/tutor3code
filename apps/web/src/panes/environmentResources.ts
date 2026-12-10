import type { EnvironmentId, HostResourcesSnapshot } from "@t3tools/contracts";

/** The readout shows the disk below this share of free space: 10%, the limit of the user's tmux bar. */
export const LOW_FREE_DISK_SHARE = 0.1;
/** The readout turns amber below this share of free memory: 10%, the limit the user set. */
export const LOW_FREE_MEMORY_SHARE = 0.1;
/**
 * Time between two reads of one environment. A read makes the stock server sample its CPU for
 * 200 ms. 15 seconds is the `status-interval` of tmux. A hidden window does not ask.
 */
export const ENVIRONMENT_RESOURCES_REFRESH_MS = 15_000;

const GIBIBYTE = 1024 ** 3;

export interface DiskSpace {
  readonly availableBytes: number;
  readonly totalBytes: number;
}

export interface EnvironmentResourcesView {
  /** "CPU07%". Null when no sample arrived. */
  readonly cpuText: string | null;
  /** "Mem09%": the share in use. Null when no sample arrived. */
  readonly memoryText: string | null;
  readonly memoryLow: boolean;
  /** "Disk93%": the share in use. Null unless it is above 90%, as in the user's tmux bar. */
  readonly diskText: string | null;
  /** One sentence for each number, and one for a number that is absent. */
  readonly description: string;
}

/** Two digits, so the numbers do not move as they cross 10. */
function formatPercent(percent: number): string {
  return `${String(Math.floor(Math.max(0, Math.min(100, percent)))).padStart(2, "0")}%`;
}

/** Multiplied before the division: 1 - 0.91 is a little less than 0.09, and would show 8%. */
function usedPercent(availableBytes: number, totalBytes: number): number {
  return ((totalBytes - availableBytes) * 100) / totalBytes;
}

/** Whole gigabytes from 10 GB, one decimal below. The unit is 1024^3 bytes, as in stock. */
export function formatGigabytes(bytes: number): string {
  const gigabytes = Math.max(0, bytes) / GIBIBYTE;
  return gigabytes >= 9.95 ? String(Math.round(gigabytes)) : gigabytes.toFixed(1);
}

function isLow(availableBytes: number, totalBytes: number, lowShare: number): boolean {
  return totalBytes > 0 && availableBytes / totalBytes < lowShare;
}

export function describeEnvironmentResources(input: {
  readonly label: string;
  readonly sample: Pick<
    HostResourcesSnapshot,
    "cpuUtilization" | "availableMemoryBytes" | "totalMemoryBytes"
  > | null;
  readonly disk: DiskSpace | null;
}): EnvironmentResourcesView {
  const { label, sample, disk } = input;
  const cpu = sample?.cpuUtilization ?? null;
  const memory = sample !== null && sample.totalMemoryBytes > 0 ? sample : null;
  const diskLow = disk !== null && isLow(disk.availableBytes, disk.totalBytes, LOW_FREE_DISK_SHARE);
  return {
    cpuText: cpu === null ? null : `CPU${formatPercent(cpu * 100)}`,
    memoryText:
      memory === null
        ? null
        : `Mem${formatPercent(usedPercent(memory.availableMemoryBytes, memory.totalMemoryBytes))}`,
    memoryLow:
      memory !== null &&
      isLow(memory.availableMemoryBytes, memory.totalMemoryBytes, LOW_FREE_MEMORY_SHARE),
    diskText: diskLow
      ? `Disk${formatPercent(usedPercent(disk.availableBytes, disk.totalBytes))}`
      : null,
    description: [
      `${label}:`,
      disk
        ? `${formatGigabytes(disk.availableBytes)} GB of ${formatGigabytes(disk.totalBytes)} GB disk space free.`
        : "The server of this environment does not report free disk space.",
      memory
        ? `${formatGigabytes(memory.availableMemoryBytes)} GB of ${formatGigabytes(memory.totalMemoryBytes)} GB memory free.`
        : "No memory reading yet.",
    ].join(" "),
  };
}

/**
 * The desktop app's own reading of its machine wins. Otherwise the disk the server reports: a
 * server older than the fork's server release omits it, and a server whose `statfs` failed sends null.
 */
export function pickDiskSpace(
  local: DiskSpace | null,
  snapshot: Pick<HostResourcesSnapshot, "diskFreeBytes" | "diskTotalBytes"> | null,
): DiskSpace | null {
  if (local !== null) return local;
  const availableBytes = snapshot?.diskFreeBytes;
  const totalBytes = snapshot?.diskTotalBytes;
  return typeof availableBytes === "number" && typeof totalBytes === "number"
    ? { availableBytes, totalBytes }
    : null;
}

/**
 * One machine, as in a tmux bar: the one of the last focused thread. Numbers of another machine
 * beside it would read as a wrong number of this one.
 */
export function pickReadoutEnvironment(
  connected: ReadonlyArray<EnvironmentId>,
  lastFocused: EnvironmentId | null,
): EnvironmentId | null {
  return lastFocused !== null && connected.includes(lastFocused)
    ? lastFocused
    : (connected[0] ?? null);
}

/**
 * Only the desktop app can read a disk, and only the disk of its own machine. That machine runs
 * the primary environment, and the background service that shares the app's T3 home.
 */
export function isLocalDiskEnvironment(input: {
  readonly environmentId: EnvironmentId;
  readonly hasDiskReader: boolean;
  readonly primaryEnvironmentId: EnvironmentId | null;
  readonly hostEnvironmentId: string | null;
}): boolean {
  return (
    input.hasDiskReader &&
    (input.environmentId === input.primaryEnvironmentId ||
      input.environmentId === input.hostEnvironmentId)
  );
}
