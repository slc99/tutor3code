import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { ThreadId } from "@t3tools/contracts";
import type { CSSProperties, SyntheticEvent } from "react";

import type { DraftId } from "../composerDraftStore";
import { cn } from "../lib/utils";
import { openCategoryPicker } from "./categoryPickerState";
import type { ThreadCategory } from "./categoryStore";
import { readTargetThreadId, useTargetCategory, useThreadCategory } from "./threadCategory";
import "./categories.css";

/** The color of a category, for the rules of `categories.css` below this element. */
export function categoryStyle(category: ThreadCategory): CSSProperties {
  return { "--category-color": category.color } as CSSProperties;
}

/** The square in the color of a category. */
export function CategorySquare({
  category,
  className,
}: {
  category: ThreadCategory;
  className?: string | undefined;
}) {
  return (
    <span
      aria-hidden
      data-category-square
      style={categoryStyle(category)}
      className={cn("size-2.5 shrink-0", className)}
    />
  );
}

const stopEvent = (event: SyntheticEvent) => event.stopPropagation();

function CategoryMark({
  category,
  readThreadId,
}: {
  category: ThreadCategory;
  readThreadId: () => ThreadId | null;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      data-category-mark={category.id}
      style={categoryStyle(category)}
      aria-label={`Change category ${category.name}`}
      // The row opens its thread on a click, drags on a press and renames on a double click.
      onPointerDown={stopEvent}
      onDoubleClick={stopEvent}
      onClick={(event) => {
        event.stopPropagation();
        openCategoryPicker(readThreadId());
      }}
    />
  );
}

type CategoryThread = Pick<EnvironmentThreadShell, "id" | "lineage">;

/** In place of the project icon of a sidebar row. A press opens the list of categories. */
export function ThreadCategoryMark({ thread }: { thread: CategoryThread }) {
  const category = useThreadCategory(thread.id, thread);
  return <CategoryMark category={category} readThreadId={() => thread.id} />;
}

/** In place of the project name of a sidebar row. */
export function ThreadCategoryName({ thread }: { thread: CategoryThread }) {
  return useThreadCategory(thread.id, thread).name;
}

export function DraftCategoryMark({ draftId }: { draftId: DraftId }) {
  const target = { kind: "draft", draftId } as const;
  return (
    <CategoryMark
      category={useTargetCategory(target)}
      readThreadId={() => readTargetThreadId(target)}
    />
  );
}

export function DraftCategoryName({ draftId }: { draftId: DraftId }) {
  return useTargetCategory({ kind: "draft", draftId }).name;
}
