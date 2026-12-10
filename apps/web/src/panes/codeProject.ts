import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import type { ScopedProjectRef } from "@t3tools/contracts";

import {
  resolveThreadActionProjectRef,
  type ChatThreadActionContext,
} from "../lib/chatThreadActions";
import { readProjects, readThreadShells } from "../state/entities";

type RuleProject = Pick<EnvironmentProject, "environmentId" | "id" | "isScratch" | "archivedAt">;
type RuleThread = Pick<
  EnvironmentThreadShell,
  "environmentId" | "projectId" | "latestUserMessageAt" | "createdAt"
>;

/**
 * Where a new thread starts. "No project" is an empty folder, so it does not pass from thread to
 * thread: the project that the user wrote to last takes its place, in any environment.
 */
export function pickCodeProject(
  wanted: ScopedProjectRef | null,
  projects: ReadonlyArray<RuleProject>,
  threads: ReadonlyArray<RuleThread>,
): ScopedProjectRef | null {
  const isWanted = (project: RuleProject) =>
    wanted !== null &&
    project.environmentId === wanted.environmentId &&
    project.id === wanted.projectId;
  const wantedProject = projects.find(isWanted);
  if (wantedProject !== undefined && !wantedProject.isScratch) return wanted;
  let best: RuleProject | null = null;
  let bestAt = -Infinity;
  for (const project of projects) {
    if (project.isScratch || project.archivedAt != null) continue;
    const usedAt = Math.max(
      0,
      ...threads
        .filter(
          (thread) =>
            thread.environmentId === project.environmentId && thread.projectId === project.id,
        )
        .map((thread) => Date.parse(thread.latestUserMessageAt ?? thread.createdAt) || 0),
    );
    if (usedAt <= bestAt) continue;
    best = project;
    bestAt = usedAt;
  }
  return best === null ? wanted : scopeProjectRef(best.environmentId, best.id);
}

export function codeProjectFor(wanted: ScopedProjectRef | null): ScopedProjectRef | null {
  return pickCodeProject(wanted, readProjects(), readThreadShells());
}

/** The same rule for the stock new-thread keys. */
export function inCodeProject(context: ChatThreadActionContext): ChatThreadActionContext {
  return {
    ...context,
    activeThread: undefined,
    activeDraftThread: null,
    defaultProjectRef: codeProjectFor(resolveThreadActionProjectRef(context)),
  };
}
