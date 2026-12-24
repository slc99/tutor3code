import { describe, expect, it } from "vite-plus/test";

import { nextPaneArrangement } from "./paneLayoutCycle";
import { listLeaves, type PaneLeaf, type PaneNode, type PaneTab } from "./paneTree";

const leaf = (id: string): PaneLeaf => ({ kind: "leaf", id, target: null });
const row = (...children: PaneNode[]): PaneNode => ({
  kind: "split",
  id: `split-${children.length}`,
  axis: "row",
  children,
  sizes: children.map(() => 1 / children.length),
});
const tabOf = (root: PaneNode): PaneTab => ({ id: "tab", root, focusedPaneId: "b" });

/** The shape without split ids and sizes: "a", or "row(a,column(b,c))". */
const shape = (node: PaneNode): string =>
  node.kind === "leaf" ? node.id : `${node.axis}(${node.children.map(shape).join(",")})`;

const WIDE = { width: 1600, height: 900 };

function cycle(tab: PaneTab, times: number, container = WIDE): string[] {
  const shapes: string[] = [];
  let current = tab;
  for (let index = 0; index < times; index += 1) {
    current = nextPaneArrangement(current, container);
    shapes.push(shape(current.root));
  }
  return shapes;
}

describe("nextPaneArrangement", () => {
  it("cycles three panes through the five arrangements, in pane order, and back", () => {
    expect(cycle(tabOf(row(leaf("a"), leaf("b"), leaf("c"))), 5)).toEqual([
      "column(a,b,c)",
      "row(a,column(b,c))",
      "column(a,row(b,c))",
      "column(row(a,b),c)",
      "row(a,b,c)",
    ]);
  });

  it("gives two panes side by side and stacked only", () => {
    expect(cycle(tabOf(row(leaf("a"), leaf("b"))), 3)).toEqual([
      "column(a,b)",
      "row(a,b)",
      "column(a,b)",
    ]);
  });

  it("keeps the focus and every pane", () => {
    const next = nextPaneArrangement(tabOf(row(leaf("a"), leaf("b"), leaf("c"))), WIDE);
    expect(next.focusedPaneId).toBe("b");
    expect(listLeaves(next.root).map((pane) => pane.id)).toEqual(["a", "b", "c"]);
  });

  it("skips an arrangement that leaves a pane under its minimum size", () => {
    // Stacked, four panes need 4 x 140 px of height.
    const narrowShort = { width: 1600, height: 500 };
    const four = tabOf(row(leaf("a"), leaf("b"), leaf("c"), leaf("d")));
    expect(cycle(four, 1, narrowShort)).toEqual(["row(a,column(b,c,d))"]);
  });

  it("leaves a tab of one pane alone", () => {
    const one = tabOf(leaf("a"));
    expect(nextPaneArrangement(one, WIDE)).toBe(one);
  });
});
