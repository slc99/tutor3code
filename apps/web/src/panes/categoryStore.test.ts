import { describe, expect, it } from "vite-plus/test";

import { createMemoryStorage } from "../lib/storage";
import { pickerRows } from "./CategoryPicker";
import {
  CATEGORY_COLORS,
  CATEGORY_STORAGE_KEY,
  createCategoryStore,
  MISC_CATEGORY,
  pickCategoryColor,
  resolveCategory,
} from "./categoryStore";

describe("pickCategoryColor", () => {
  it("gives a color that no category has, until each color is in use", () => {
    const store = createCategoryStore(createMemoryStorage()).getState();
    const colors = CATEGORY_COLORS.map((_, index) => store.ensureCategory(`c${index}`)!.color);
    expect(new Set(colors)).toEqual(new Set(CATEGORY_COLORS));
  });

  it("then gives one of the colors that the fewest categories have", () => {
    const used = CATEGORY_COLORS.map((color, index) => ({
      id: `${index}`,
      name: `${index}`,
      color,
    }));
    const twice = [...used, ...used.slice(1)];
    expect(pickCategoryColor(twice, () => 0.99)).toBe(CATEGORY_COLORS[0]);
  });
});

describe("categoryStore", () => {
  it("makes one category of a name, and finds it again in any case", () => {
    const store = createCategoryStore(createMemoryStorage());
    const made = store.getState().ensureCategory("  babbage  <> golem ")!;
    expect(made.name).toBe("babbage <> golem");
    expect(store.getState().ensureCategory("Babbage <> Golem")).toBe(made);
    expect(store.getState().ensureCategory("misc")).toBe(MISC_CATEGORY);
    expect(store.getState().ensureCategory("   ")).toBeNull();
    expect(store.getState().categories).toHaveLength(1);
  });

  it("gives a child thread the category of its parent, then of its root, until it has its own", () => {
    const store = createCategoryStore(createMemoryStorage());
    const golem = store.getState().ensureCategory("golem")!;
    const teleop = store.getState().ensureCategory("teleop")!;
    const ids = ["child", "parent", "root"];
    expect(resolveCategory(store.getState(), ids)).toBe(MISC_CATEGORY);
    store.getState().assignThread("root", golem.id);
    expect(resolveCategory(store.getState(), ids)).toBe(golem);
    store.getState().assignThread("parent", teleop.id);
    expect(resolveCategory(store.getState(), ids)).toBe(teleop);
    store.getState().assignThread("child", MISC_CATEGORY.id);
    expect(resolveCategory(store.getState(), ids)).toBe(MISC_CATEGORY);
  });

  it("changes the name and the color, and keeps the name where another category has it", () => {
    const store = createCategoryStore(createMemoryStorage());
    const golem = store.getState().ensureCategory("golem")!;
    store.getState().ensureCategory("teleop");
    const color = CATEGORY_COLORS.find((candidate) => candidate !== golem.color)!;
    store.getState().updateCategory(golem.id, { name: "Teleop", color });
    expect(store.getState().categories[0]).toEqual({ id: golem.id, name: "golem", color });
    store.getState().updateCategory(golem.id, { name: "Golem v2", color });
    expect(store.getState().categories[0]!.name).toBe("Golem v2");
  });

  it("gives the threads of a removed category to Misc", () => {
    const store = createCategoryStore(createMemoryStorage());
    const golem = store.getState().ensureCategory("golem")!;
    store.getState().assignThread("a", golem.id);
    store.getState().removeCategory(golem.id);
    expect(store.getState().categoryIdByThreadId).toEqual({});
    expect(resolveCategory(store.getState(), ["a"])).toBe(MISC_CATEGORY);
  });

  it("restores the categories in a new store, and drops what is not valid", () => {
    const storage = createMemoryStorage();
    const written = createCategoryStore(storage);
    const golem = written.getState().ensureCategory("golem")!;
    written.getState().assignThread("a", golem.id);
    expect(createCategoryStore(storage).getState()).toMatchObject({
      categories: [golem],
      categoryIdByThreadId: { a: golem.id },
    });

    void storage.setItem(
      CATEGORY_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        state: {
          categories: [
            golem,
            golem,
            { id: "x", name: " " },
            4,
            { id: "y", name: "y", color: "red" },
          ],
          categoryIdByThreadId: { a: golem.id, b: "gone", c: 7, d: "misc" },
        },
      }),
    );
    const restored = createCategoryStore(storage).getState();
    expect(restored.categories.map(({ id }) => id)).toEqual([golem.id, "y"]);
    expect(CATEGORY_COLORS).toContain(restored.categories[1]!.color);
    expect(restored.categoryIdByThreadId).toEqual({ a: golem.id, d: "misc" });
  });
});

describe("pickerRows", () => {
  const categories = ["teleop", "bin map"].map((name) => ({ id: name, name, color: "#ffffff" }));
  const labels = (query: string) =>
    pickerRows(categories, query).map((row) =>
      row.kind === "create" ? `+${row.name}` : row.category.name,
    );

  it("lists the categories by name with Misc last, and offers to make a new one", () => {
    expect(labels("")).toEqual(["bin map", "teleop", "Misc"]);
    expect(labels("TEL")).toEqual(["teleop", "+TEL"]);
    expect(labels("Teleop")).toEqual(["teleop"]);
    expect(labels("golem")).toEqual(["+golem"]);
  });
});
