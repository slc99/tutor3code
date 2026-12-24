import {
  createPaneId,
  listLeaves,
  minExtentPx,
  type PaneAxis,
  type PaneContainerSize,
  type PaneLeaf,
  type PaneNode,
  type PaneTab,
} from "./paneTree";

/*
 * Cmd+Shift+Space: the panes of the tab take the next of five arrangements, as tmux's
 * next-layout does. The panes keep their order and the focus stays where it is. The first pane
 * in that order is the main pane of the two "main" arrangements; Cmd+[ and Cmd+] change it.
 */

// The share of the main pane in the two "main" arrangements.
const MAIN_SHARE = 0.6;

function split(axis: PaneAxis, children: ReadonlyArray<PaneNode>, sizes?: number[]): PaneNode {
  if (children.length === 1) return children[0]!;
  return {
    kind: "split",
    id: createPaneId("split"),
    axis,
    children,
    sizes: sizes ?? children.map(() => 1 / children.length),
  };
}

function withMain(axis: PaneAxis, leaves: ReadonlyArray<PaneLeaf>): PaneNode {
  const [main, ...rest] = leaves;
  const other: PaneAxis = axis === "row" ? "column" : "row";
  return split(axis, [main!, split(other, rest)], [MAIN_SHARE, 1 - MAIN_SHARE]);
}

/** Rows of a grid, read left to right and top to bottom, as square as the count allows. */
function tiled(leaves: ReadonlyArray<PaneLeaf>): PaneNode {
  const columns = Math.ceil(Math.sqrt(leaves.length));
  const rows: PaneNode[] = [];
  for (let start = 0; start < leaves.length; start += columns) {
    rows.push(split("row", leaves.slice(start, start + columns)));
  }
  return split("column", rows);
}

/** The arrangements in cycle order: side by side, stacked, main left, main on top, grid. */
function paneArrangements(leaves: ReadonlyArray<PaneLeaf>): ReadonlyArray<PaneNode> {
  return [
    split("row", leaves),
    split("column", leaves),
    withMain("row", leaves),
    withMain("column", leaves),
    tiled(leaves),
  ];
}

/** The shape of a node without its sizes, so a resized arrangement still counts as itself. */
function shapeOf(node: PaneNode): string {
  return node.kind === "leaf"
    ? node.id
    : `${node.axis}(${node.children.map((child) => shapeOf(child)).join(",")})`;
}

function fits(node: PaneNode, container: PaneContainerSize): boolean {
  return (
    minExtentPx(node, "row") <= container.width && minExtentPx(node, "column") <= container.height
  );
}

/**
 * The tab with its panes in the next arrangement after the one it shows, skipping arrangements
 * that are the same shape or leave a pane under its minimum size. A tab in no arrangement takes
 * the first. The same tab when it has one pane or nothing else fits.
 */
export function nextPaneArrangement(tab: PaneTab, container: PaneContainerSize): PaneTab {
  const leaves = listLeaves(tab.root);
  if (leaves.length < 2) return tab;
  const seen = new Set<string>();
  const options = paneArrangements(leaves).filter((node) => {
    const shape = shapeOf(node);
    if (seen.has(shape)) return false;
    seen.add(shape);
    return true;
  });
  const current = options.findIndex((node) => shapeOf(node) === shapeOf(tab.root));
  for (let step = 1; step <= options.length; step += 1) {
    const candidate = options[(current + step) % options.length]!;
    if (shapeOf(candidate) === shapeOf(tab.root)) return tab;
    if (fits(candidate, container)) return { ...tab, root: candidate };
  }
  return tab;
}
