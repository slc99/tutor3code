import type { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { pickCodeProject } from "./codeProject";

const MAC = "mac" as EnvironmentId;
const BOX = "box" as EnvironmentId;
const project = (environmentId: EnvironmentId, id: string, isScratch = false) => ({
  environmentId,
  id: id as ProjectId,
  archivedAt: null,
  ...(isScratch ? { isScratch: true as const } : {}),
});
const ref = (environmentId: EnvironmentId, id: string) => ({
  environmentId,
  projectId: id as ProjectId,
});
const thread = (environmentId: EnvironmentId, id: string, at: string) => ({
  ...ref(environmentId, id),
  latestUserMessageAt: at,
  createdAt: at,
});

describe("pickCodeProject", () => {
  const projects = [
    project(MAC, "scratch", true),
    project(BOX, "codebase"),
    project(BOX, "tutor3code"),
  ];
  const threads = [
    thread(BOX, "codebase", "2026-12-08T12:00:00.000Z"),
    thread(BOX, "tutor3code", "2026-12-01T12:00:00.000Z"),
    thread(MAC, "scratch", "2026-12-08T13:00:00.000Z"),
  ];

  it("keeps a project that has code", () => {
    expect(pickCodeProject(ref(BOX, "tutor3code"), projects, threads)).toEqual(
      ref(BOX, "tutor3code"),
    );
  });

  it("takes the project that the user wrote to last in place of No project", () => {
    expect(pickCodeProject(ref(MAC, "scratch"), projects, threads)).toEqual(ref(BOX, "codebase"));
    expect(pickCodeProject(null, projects, threads)).toEqual(ref(BOX, "codebase"));
  });

  it("stays in No project when there is no other project", () => {
    const only = [project(MAC, "scratch", true)];
    expect(pickCodeProject(ref(MAC, "scratch"), only, threads)).toEqual(ref(MAC, "scratch"));
  });
});
