import type { ScopedThreadRef } from "@t3tools/contracts";

import {
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbSeparator,
  WorkspaceBreadcrumbText,
} from "../components/WorkspaceBreadcrumb";
import { useQuietThreadShell } from "../state/entities";
import { CategorySquare } from "./CategoryMark";
import { openCategoryPicker } from "./categoryPickerState";
import { useThreadCategory } from "./threadCategory";

/** In place of the project in the header of a chat: the category. A press changes it. */
export function CategoryBreadcrumb({ threadRef }: { threadRef: ScopedThreadRef }) {
  const category = useThreadCategory(threadRef.threadId, useQuietThreadShell(threadRef));
  return (
    <>
      <WorkspaceBreadcrumbItem className="shrink">
        <button
          type="button"
          data-category-breadcrumb
          aria-label={`Change category ${category.name}`}
          onClick={() => openCategoryPicker(threadRef.threadId)}
          className="inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <CategorySquare category={category} />
          <WorkspaceBreadcrumbText>{category.name}</WorkspaceBreadcrumbText>
        </button>
      </WorkspaceBreadcrumbItem>
      <WorkspaceBreadcrumbSeparator>
        <WorkspaceBreadcrumbText>/</WorkspaceBreadcrumbText>
      </WorkspaceBreadcrumbSeparator>
    </>
  );
}
