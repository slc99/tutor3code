import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { ScopedThreadRef, ThreadId } from "@t3tools/contracts";

import { useComposerDraftStore } from "../composerDraftStore";
import { readThreadShell, readThreadShells, useQuietThreadShell } from "../state/entities";
import {
  resolveCategory,
  useCategoryStore,
  type CategoryData,
  type ThreadCategory,
} from "./categoryStore";
import type { PaneTarget } from "./paneTree";

type LineageShell = Pick<EnvironmentThreadShell, "lineage"> | null;

/** A subagent, a side chat and a fork have the category of their parent until they get their own. */
function categoryThreadIds(threadId: ThreadId, shell: LineageShell): ReadonlyArray<string> {
  const lineage = shell?.lineage;
  return lineage?.parentThreadId
    ? [threadId, lineage.parentThreadId, lineage.rootThreadId]
    : [threadId];
}

export function readThreadCategory(
  threadRef: ScopedThreadRef,
  data: CategoryData = useCategoryStore.getState(),
): ThreadCategory {
  return resolveCategory(data, categoryThreadIds(threadRef.threadId, readThreadShell(threadRef)));
}

/** The thread id of a pane: a draft has the id of the thread that it becomes. */
export function readTargetThreadId(target: PaneTarget): ThreadId | null {
  if (target === null) return null;
  if (target.kind === "server") return target.threadRef.threadId;
  const drafts = useComposerDraftStore.getState();
  return (
    drafts.getDraftSession(target.draftId)?.threadId ??
    drafts.getPromotedDraftRedirect(target.draftId)?.threadId ??
    null
  );
}

function readTargetCategoryId(target: PaneTarget): string {
  const data = useCategoryStore.getState();
  if (target?.kind === "server") return readThreadCategory(target.threadRef, data).id;
  const threadId = readTargetThreadId(target);
  return resolveCategory(data, threadId === null ? [] : [threadId]).id;
}

/** For `resolveCategory` where only the thread id is known. */
export function readCategoryThreadIds(threadId: ThreadId): ReadonlyArray<string> {
  const shell = readThreadShells().find((candidate) => candidate.id === threadId) ?? null;
  return categoryThreadIds(threadId, shell);
}

export function useThreadCategory(threadId: ThreadId | null, shell: LineageShell): ThreadCategory {
  return useCategoryStore((data) =>
    resolveCategory(data, threadId === null ? [] : categoryThreadIds(threadId, shell)),
  );
}

export function useTargetCategory(target: PaneTarget): ThreadCategory {
  const draftId = target?.kind === "draft" ? target.draftId : null;
  const draftThreadId = useComposerDraftStore((store) =>
    draftId === null
      ? null
      : (store.getDraftSession(draftId)?.threadId ??
        store.getPromotedDraftRedirect(draftId)?.threadId ??
        null),
  );
  const threadRef = target?.kind === "server" ? target.threadRef : null;
  const shell = useQuietThreadShell(threadRef);
  return useThreadCategory(threadRef?.threadId ?? draftThreadId, shell);
}

/**
 * A new draft has the category of the thread it was started from. The stock new-thread flow calls
 * this for each draft that it opens (hunk set `c1-categories`).
 */
export function inheritCategory(threadId: ThreadId, from: PaneTarget): void {
  if (from === null || readTargetThreadId(from) === threadId) return;
  useCategoryStore.getState().assignThread(threadId, readTargetCategoryId(from));
}

/** A send that failed gives the draft a new thread id, and the category goes with it. */
export function installCategoryOfDrafts(): () => void {
  return useComposerDraftStore.subscribe((state, previous) => {
    if (state.draftThreadsByThreadKey === previous.draftThreadsByThreadKey) return;
    for (const [draftId, session] of Object.entries(state.draftThreadsByThreadKey)) {
      const oldThreadId = previous.draftThreadsByThreadKey[draftId]?.threadId;
      if (oldThreadId === undefined || oldThreadId === session.threadId) continue;
      const { assignThread, categoryIdByThreadId } = useCategoryStore.getState();
      const categoryId = categoryIdByThreadId[oldThreadId];
      if (categoryId !== undefined) assignThread(session.threadId, categoryId);
    }
  });
}
