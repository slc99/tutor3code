import { EnvironmentId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  describeEnvironmentResources,
  formatGigabytes,
  isLocalDiskEnvironment,
  LOW_FREE_DISK_SHARE,
  LOW_FREE_MEMORY_SHARE,
  pickDiskSpace,
  pickReadoutEnvironment,
} from "./environmentResources";

const GB = 1024 ** 3;
const box = EnvironmentId.make("box");
const laptop = EnvironmentId.make("laptop");

describe("environmentResources", () => {
  it.each([
    [41.4 * GB, "41"],
    [9.94 * GB, "9.9"],
    [9.96 * GB, "10"],
    [0.52 * GB, "0.5"],
    [-1, "0.0"],
  ])("formats %d bytes as %s GB", (bytes, text) => {
    expect(formatGigabytes(bytes)).toBe(text);
  });

  const sample = (cpuUtilization: number | null, freeMemory: number) => ({
    cpuUtilization,
    availableMemoryBytes: freeMemory * GB,
    totalMemoryBytes: 100 * GB,
  });
  const disk = (free: number) => ({ availableBytes: free * GB, totalBytes: 100 * GB });

  it("shows the CPU and memory in use with two digits, and no disk that has room", () => {
    expect(
      describeEnvironmentResources({ label: "box", sample: sample(0.079, 91), disk: disk(10) }),
    ).toEqual({
      cpuText: "CPU07%",
      memoryText: "Mem09%",
      memoryLow: false,
      diskText: null,
      description: "box: 10 GB of 100 GB disk space free. 91 GB of 100 GB memory free.",
    });
  });

  it("shows the disk once it is more than 90% full, and marks memory that is nearly out", () => {
    expect(LOW_FREE_DISK_SHARE).toBe(0.1);
    expect(LOW_FREE_MEMORY_SHARE).toBe(0.1);
    expect(
      describeEnvironmentResources({ label: "box", sample: sample(1, 5), disk: disk(6) }),
    ).toMatchObject({
      cpuText: "CPU100%",
      memoryText: "Mem95%",
      memoryLow: true,
      diskText: "Disk94%",
    });
  });

  it("leaves out what a server does not report", () => {
    const none = { cpuText: null, memoryText: null, memoryLow: false, diskText: null };
    expect(describeEnvironmentResources({ label: "box", sample: null, disk: null })).toMatchObject(
      none,
    );
    const empty = { cpuUtilization: null, availableMemoryBytes: 0, totalMemoryBytes: 0 };
    expect(describeEnvironmentResources({ label: "box", sample: empty, disk: null })).toMatchObject(
      none,
    );
  });

  it("reads the machine of the last focused thread, or the first one", () => {
    expect(pickReadoutEnvironment([laptop, box], box)).toBe(box);
    expect(pickReadoutEnvironment([laptop, box], null)).toBe(laptop);
    // The focused thread can belong to an environment that lost its connection.
    expect(pickReadoutEnvironment([laptop], box)).toBe(laptop);
    expect(pickReadoutEnvironment([], box)).toBeNull();
  });

  it("takes the disk from the server's sample, unless the desktop app read its own machine", () => {
    const local = { availableBytes: 5 * GB, totalBytes: 500 * GB };
    const sample = { diskFreeBytes: 41 * GB, diskTotalBytes: 400 * GB };
    expect(pickDiskSpace(null, sample)).toEqual({ availableBytes: 41 * GB, totalBytes: 400 * GB });
    expect(pickDiskSpace(local, sample)).toBe(local);
    // An older server omits the fields, and a server whose statfs failed sends null.
    expect(pickDiskSpace(null, {})).toBeNull();
    expect(pickDiskSpace(null, { diskFreeBytes: 41 * GB, diskTotalBytes: null })).toBeNull();
    expect(pickDiskSpace(null, null)).toBeNull();
  });

  it("reads the disk only for the machine of the desktop app", () => {
    const ask = (environmentId: EnvironmentId, hasDiskReader = true) =>
      isLocalDiskEnvironment({
        environmentId,
        hasDiskReader,
        primaryEnvironmentId: laptop,
        hostEnvironmentId: "service",
      });
    expect(ask(laptop)).toBe(true);
    expect(ask(EnvironmentId.make("service"))).toBe(true);
    expect(ask(box)).toBe(false);
    // A browser has no reader, and its primary environment can be a remote server.
    expect(ask(laptop, false)).toBe(false);
  });
});
