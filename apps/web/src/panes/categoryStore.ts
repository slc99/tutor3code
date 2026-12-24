import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { resolveStorage, type StateStorage } from "../lib/storage";
import { randomUUID } from "../lib/utils";
import { followOtherWindows } from "./forkStorageSync";

/** A label that the user gives to threads. It has no link to a project, a folder or a tab. */
export interface ThreadCategory {
  readonly id: string;
  readonly name: string;
  /** A hex color. */
  readonly color: string;
}

/** The category of a thread that has none. It has no entry in the store. */
export const MISC_CATEGORY: ThreadCategory = { id: "misc", name: "Misc", color: "#a3a3a3" };

/** Twelve hues that stay apart from each other, and readable as text on black. */
export const CATEGORY_COLORS: ReadonlyArray<string> = [
  "#ff6b6b",
  "#ff922b",
  "#ffd43b",
  "#a9e34b",
  "#51cf66",
  "#20c9a6",
  "#22d3ee",
  "#4dabf7",
  "#8c9eff",
  "#b794ff",
  "#e879f9",
  "#ff8cc3",
];

export const MAX_CATEGORY_NAME_LENGTH = 40;

// The dev box runs the stock server, which has no field for a category, so the categories stay in
// the browser storage of this client.
export const CATEGORY_STORAGE_KEY = "t3code-fork:categories:v1";
const CATEGORY_STORAGE_VERSION = 1;

export interface CategoryData {
  readonly categories: ReadonlyArray<ThreadCategory>;
  /** `misc` is an entry too: a child thread then does not follow its parent. */
  readonly categoryIdByThreadId: Readonly<Record<string, string>>;
}

const EMPTY_CATEGORY_DATA: CategoryData = { categories: [], categoryIdByThreadId: {} };

export function normalizeCategoryName(name: string): string {
  return name.replaceAll(/\s+/g, " ").trim().slice(0, MAX_CATEGORY_NAME_LENGTH).trim();
}

/** A random color of those that the fewest categories have: an unused one while there is one. */
export function pickCategoryColor(
  categories: ReadonlyArray<ThreadCategory>,
  random: () => number = Math.random,
): string {
  const uses = (color: string) => categories.filter((category) => category.color === color).length;
  const fewest = Math.min(...CATEGORY_COLORS.map(uses));
  const free = CATEGORY_COLORS.filter((color) => uses(color) === fewest);
  return free[Math.floor(random() * free.length)] ?? CATEGORY_COLORS[0]!;
}

/** The category with this name, in any case. Misc included. */
export function findCategoryByName(
  categories: ReadonlyArray<ThreadCategory>,
  name: string,
): ThreadCategory | null {
  const wanted = normalizeCategoryName(name).toLowerCase();
  return (
    [...categories, MISC_CATEGORY].find((category) => category.name.toLowerCase() === wanted) ??
    null
  );
}

/** The category of the first thread id that has one: the thread, then its parent, then its root. */
export function resolveCategory(
  data: CategoryData,
  threadIds: ReadonlyArray<string>,
): ThreadCategory {
  for (const threadId of threadIds) {
    const categoryId = data.categoryIdByThreadId[threadId];
    if (categoryId === undefined) continue;
    return data.categories.find((category) => category.id === categoryId) ?? MISC_CATEGORY;
  }
  return MISC_CATEGORY;
}

function sanitizeCategoryData(stored: unknown): CategoryData {
  if (typeof stored !== "object" || stored === null) return EMPTY_CATEGORY_DATA;
  const listed: unknown = Reflect.get(stored, "categories");
  const assigned: unknown = Reflect.get(stored, "categoryIdByThreadId");
  const categories: ThreadCategory[] = [];
  for (const entry of Array.isArray(listed) ? (listed as ReadonlyArray<unknown>) : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const id: unknown = Reflect.get(entry, "id");
    const name: unknown = Reflect.get(entry, "name");
    const color: unknown = Reflect.get(entry, "color");
    if (typeof id !== "string" || typeof name !== "string" || id === MISC_CATEGORY.id) continue;
    const cleanName = normalizeCategoryName(name);
    if (cleanName === "" || categories.some((category) => category.id === id)) continue;
    const known = typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color);
    categories.push({ id, name: cleanName, color: known ? color : pickCategoryColor(categories) });
  }
  return {
    categories,
    categoryIdByThreadId:
      typeof assigned === "object" && assigned !== null
        ? Object.fromEntries(
            Object.entries(assigned).filter(
              (entry): entry is [string, string] =>
                typeof entry[1] === "string" &&
                (entry[1] === MISC_CATEGORY.id ||
                  categories.some((category) => category.id === entry[1])),
            ),
          )
        : {},
  };
}

export interface CategoryStoreState extends CategoryData {
  /** The category of that name, made now when there is none. Null for an empty name. */
  ensureCategory: (name: string) => ThreadCategory | null;
  /** An empty name, and the name of another category, keep the old name. */
  updateCategory: (id: string, change: { readonly name: string; readonly color: string }) => void;
  /** Its threads have no category after this. */
  removeCategory: (id: string) => void;
  assignThread: (threadId: string, categoryId: string) => void;
}

/** The storage is a parameter so a test can open a second store on the same stored value. */
export function createCategoryStore(storage: StateStorage) {
  return create<CategoryStoreState>()(
    persist(
      (set, get) => ({
        ...EMPTY_CATEGORY_DATA,
        ensureCategory: (name) => {
          const { categories } = get();
          const cleanName = normalizeCategoryName(name);
          if (cleanName === "") return null;
          const existing = findCategoryByName(categories, cleanName);
          if (existing !== null) return existing;
          const category: ThreadCategory = {
            id: randomUUID(),
            name: cleanName,
            color: pickCategoryColor(categories),
          };
          set({ categories: [...categories, category] });
          return category;
        },
        updateCategory: (id, change) => {
          set((state) => {
            const name = normalizeCategoryName(change.name);
            const taken = findCategoryByName(state.categories, name);
            const free = name !== "" && (taken === null || taken.id === id);
            return {
              categories: state.categories.map((category) =>
                category.id === id
                  ? { id, name: free ? name : category.name, color: change.color }
                  : category,
              ),
            };
          });
        },
        removeCategory: (id) => {
          set((state) => ({
            categories: state.categories.filter((category) => category.id !== id),
            categoryIdByThreadId: Object.fromEntries(
              Object.entries(state.categoryIdByThreadId).filter((entry) => entry[1] !== id),
            ),
          }));
        },
        assignThread: (threadId, categoryId) => {
          set((state) =>
            state.categoryIdByThreadId[threadId] === categoryId
              ? state
              : {
                  categoryIdByThreadId: { ...state.categoryIdByThreadId, [threadId]: categoryId },
                },
          );
        },
      }),
      {
        name: CATEGORY_STORAGE_KEY,
        version: CATEGORY_STORAGE_VERSION,
        storage: createJSONStorage(() => storage),
        partialize: ({ categories, categoryIdByThreadId }) => ({
          categories,
          categoryIdByThreadId,
        }),
        merge: (persistedState, currentState) => ({
          ...currentState,
          ...sanitizeCategoryData(persistedState),
        }),
      },
    ),
  );
}

export const useCategoryStore = createCategoryStore(
  resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined),
);
followOtherWindows(useCategoryStore);
