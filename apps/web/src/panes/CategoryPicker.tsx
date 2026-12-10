import type { ThreadId } from "@t3tools/contracts";
import { useRouter } from "@tanstack/react-router";
import { CheckIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";

import { CommandDialog, CommandDialogPopup, CommandFooter } from "../components/ui/command";
import { Kbd } from "../components/ui/kbd";
import { cn } from "../lib/utils";
import { CategorySquare } from "./CategoryMark";
import { closeCategoryPicker, useCategoryPicker } from "./categoryPickerState";
import {
  CATEGORY_COLORS,
  findCategoryByName,
  MAX_CATEGORY_NAME_LENGTH,
  MISC_CATEGORY,
  normalizeCategoryName,
  resolveCategory,
  useCategoryStore,
  type ThreadCategory,
} from "./categoryStore";
import { openCategoryInNewTab } from "./categoryTab";
import { returnFocusToFocusedPane } from "./paneFocusInput";
import { readCategoryThreadIds } from "./threadCategory";

type PickerRow =
  | { readonly kind: "category"; readonly category: ThreadCategory }
  | { readonly kind: "create"; readonly name: string };

/** The categories by name, Misc last, then the offer to make one of a new name. */
export function pickerRows(
  categories: ReadonlyArray<ThreadCategory>,
  query: string,
): ReadonlyArray<PickerRow> {
  const name = normalizeCategoryName(query);
  const wanted = name.toLowerCase();
  const sorted = categories.toSorted((left, right) => left.name.localeCompare(right.name));
  const rows: PickerRow[] = [...sorted, MISC_CATEGORY]
    .filter((category) => category.name.toLowerCase().includes(wanted))
    .map((category) => ({ kind: "category", category }));
  return name === "" || findCategoryByName(categories, name) !== null
    ? rows
    : [...rows, { kind: "create", name }];
}

const FIELD_CLASS =
  "h-9 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-placeholder";

function Hint({ keys, children }: { keys: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 text-xs">
      <Kbd>{keys}</Kbd>
      {children}
    </span>
  );
}

function isComposing(event: ReactKeyboardEvent): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

function CategoryEditor({ category, onDone }: { category: ThreadCategory; onDone: () => void }) {
  const [name, setName] = useState(category.name);
  const [color, setColor] = useState(category.color);
  const save = () => {
    useCategoryStore.getState().updateCategory(category.id, { name, color });
    onDone();
  };
  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (isComposing(event)) return;
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step === 0 && event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    if (step === 0) return event.key === "Enter" ? save() : onDone();
    const count = CATEGORY_COLORS.length;
    const from = CATEGORY_COLORS.indexOf(color);
    setColor(CATEGORY_COLORS[(Math.max(from, 0) + step + count) % count]!);
  };
  return (
    <div onKeyDown={onKeyDown}>
      <div className="flex items-center gap-2.5 px-4 py-1.5">
        <CategorySquare category={{ ...category, color }} />
        <input
          autoFocus
          aria-label="Category name"
          value={name}
          maxLength={MAX_CATEGORY_NAME_LENGTH}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setName(event.target.value)}
          className={FIELD_CLASS}
        />
      </div>
      <div role="radiogroup" aria-label="Category color" className="flex flex-wrap gap-2 px-4 pb-3">
        {CATEGORY_COLORS.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            tabIndex={-1}
            aria-checked={option === color}
            aria-label={option}
            onClick={() => setColor(option)}
            className={cn(
              "flex size-6 cursor-pointer items-center justify-center border",
              option === color ? "border-foreground" : "border-transparent",
            )}
          >
            <CategorySquare category={{ ...category, color: option }} className="size-4" />
          </button>
        ))}
      </div>
      <CommandFooter className="justify-start">
        <Hint keys="↑↓">Color</Hint>
        <Hint keys="Enter">Save</Hint>
        <Hint keys="Esc">Back</Hint>
      </CommandFooter>
    </div>
  );
}

function CategoryList({ threadId }: { threadId: ThreadId }) {
  const router = useRouter();
  const categories = useCategoryStore((state) => state.categories);
  const assigned = useCategoryStore((state) => state.categoryIdByThreadId);
  const [threadIds] = useState(() => readCategoryThreadIds(threadId));
  const current = resolveCategory({ categories, categoryIdByThreadId: assigned }, threadIds);
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const rows = pickerRows(categories, query);
  const currentIndex = rows.findIndex(
    (row) => row.kind === "category" && row.category.id === current.id,
  );
  const index = Math.min(
    highlighted ?? (query === "" ? Math.max(currentIndex, 0) : 0),
    rows.length - 1,
  );
  const editing = categories.find((category) => category.id === editingId);
  if (editing !== undefined) {
    return <CategoryEditor category={editing} onDone={() => setEditingId(null)} />;
  }

  const pick = (row: PickerRow | undefined) => {
    if (row === undefined) return;
    const store = useCategoryStore.getState();
    const category = row.kind === "create" ? store.ensureCategory(row.name) : row.category;
    if (category !== null) store.assignThread(threadId, category.id);
    closeCategoryPicker();
  };
  // The first press asks, the second one deletes.
  const remove = (category: ThreadCategory) => {
    if (deletingId !== category.id) return setDeletingId(category.id);
    useCategoryStore.getState().removeCategory(category.id);
    setDeletingId(null);
  };
  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (isComposing(event)) return;
    const mod = event.metaKey || event.ctrlKey;
    const row = rows[index];
    const editable =
      row?.kind === "category" && row.category.id !== MISC_CATEGORY.id ? row.category : null;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlighted((index + step + rows.length) % rows.length);
      setDeletingId(null);
    } else if (event.key === "Enter" && mod && row?.kind === "category") {
      closeCategoryPicker();
      openCategoryInNewTab(router, row.category);
    } else if (event.key === "Enter") {
      pick(row);
    } else if (mod && event.key.toLowerCase() === "e" && editable !== null) {
      setEditingId(editable.id);
    } else if (mod && event.key === "Backspace" && query === "" && editable !== null) {
      remove(editable);
    } else if (mod && event.key.toLowerCase() === "g") {
      closeCategoryPicker();
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };
  const threadCount = (id: string) =>
    Object.values(assigned).filter((value) => value === id).length;

  return (
    <div onKeyDown={onKeyDown}>
      <div className="px-4 py-1.5">
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls="category-list"
          aria-label="Category"
          aria-activedescendant={`category-row-${index}`}
          placeholder="Pick a category, or type a new one"
          value={query}
          maxLength={MAX_CATEGORY_NAME_LENGTH}
          onChange={(event) => {
            setQuery(event.target.value);
            setHighlighted(null);
            setDeletingId(null);
          }}
          className={FIELD_CLASS}
        />
      </div>
      <div
        id="category-list"
        role="listbox"
        aria-label="Categories"
        className="max-h-72 overflow-y-auto border-t border-foreground/[0.07] p-1.5"
      >
        {rows.map((row, rowIndex) => (
          <div
            key={row.kind === "create" ? "create" : row.category.id}
            id={`category-row-${rowIndex}`}
            role="option"
            aria-selected={rowIndex === index}
            onPointerMove={() => {
              if (rowIndex !== index) setHighlighted(rowIndex);
            }}
            onClick={() => pick(row)}
            className={cn(
              "group/category flex h-8 cursor-pointer items-center gap-2.5 px-2.5 text-sm",
              rowIndex === index ? "bg-accent text-foreground" : "text-muted-foreground",
            )}
          >
            {row.kind === "create" ? (
              <>
                <PlusIcon className="size-3.5 shrink-0" />
                <span className="truncate">Create “{row.name}”</span>
              </>
            ) : (
              <>
                <CategorySquare category={row.category} />
                <span className="min-w-0 truncate">{row.category.name}</span>
                {row.category.id === current.id ? (
                  <CheckIcon aria-label="Current" className="size-3.5 shrink-0" />
                ) : null}
                {deletingId === row.category.id ? (
                  <span className="ml-auto shrink-0 text-destructive-foreground text-xs">
                    Press again to delete. {threadCount(row.category.id)} threads go to Misc.
                  </span>
                ) : null}
                {row.category.id === MISC_CATEGORY.id ? null : (
                  <span
                    className={cn(
                      "flex shrink-0 items-center gap-1",
                      deletingId !== row.category.id && "ml-auto",
                      rowIndex === index ? "" : "invisible",
                    )}
                  >
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label={`Edit ${row.category.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setEditingId(row.category.id);
                      }}
                      className="cursor-pointer p-1 hover:text-foreground"
                    >
                      <PencilIcon className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label={`Delete ${row.category.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        remove(row.category);
                      }}
                      className="cursor-pointer p-1 hover:text-foreground"
                    >
                      <Trash2Icon className="size-3.5" />
                    </button>
                  </span>
                )}
              </>
            )}
          </div>
        ))}
      </div>
      <CommandFooter className="justify-start">
        <Hint keys="Enter">Pick</Hint>
        <Hint keys="⌘E">Edit</Hint>
        <Hint keys="⌘⌫">Delete</Hint>
        <Hint keys="⌘Enter">Open all</Hint>
      </CommandFooter>
    </div>
  );
}

/** The list that changes the category of one thread. The pane keys rest while it is open. */
export function CategoryPicker() {
  const threadId = useCategoryPicker((state) => state.threadId);
  return (
    <CommandDialog
      open={threadId !== null}
      onOpenChange={(open) => {
        if (!open) closeCategoryPicker();
      }}
    >
      {threadId === null ? null : (
        <CommandDialogPopup
          data-keybinding-capture
          aria-label="Change category"
          className="max-w-md"
          finalFocus={() => {
            returnFocusToFocusedPane();
            return false;
          }}
        >
          <CategoryList key={threadId} threadId={threadId} />
        </CommandDialogPopup>
      )}
    </CommandDialog>
  );
}
