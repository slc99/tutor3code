import type { ThreadId } from "@t3tools/contracts";
import { create } from "zustand";

/** The thread whose category the open list changes. Null: the list is closed. */
export const useCategoryPicker = create<{ readonly threadId: ThreadId | null }>()(() => ({
  threadId: null,
}));

export function openCategoryPicker(threadId: ThreadId | null): void {
  useCategoryPicker.setState({ threadId });
}

export function closeCategoryPicker(): void {
  useCategoryPicker.setState({ threadId: null });
}

/** The tab whose name is a text field now. */
export const usePaneTabRename = create<{ readonly tabId: string | null }>()(() => ({
  tabId: null,
}));
