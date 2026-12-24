import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";

import { act, render } from "../../test/render";
import { PaneCellContext } from "./paneContext";
import { useThreadLinkMenu } from "./threadLinkMenu";

const opened = vi.hoisted(() => ({ pane: vi.fn(), tab: vi.fn() }));
vi.mock(import("@tanstack/react-router"), async (original) => ({
  ...(await original()),
  useRouter: (() => ({})) as never,
}));
vi.mock(import("./besidePane"), () => ({ openThreadBesidePane: opened.pane as never }));
vi.mock(import("./paneActions"), () => ({ openThreadInNewTab: opened.tab as never }));

const HERE = scopeThreadRef(EnvironmentId.make("env"), ThreadId.make("here"));
const LINKED = scopeThreadRef(EnvironmentId.make("env"), ThreadId.make("linked"));

function Link() {
  const onContextMenu = useThreadLinkMenu(LINKED);
  return (
    <a href="#linked" onContextMenu={onContextMenu}>
      Linked agent
    </a>
  );
}

async function rightClickAndPick(label: string, picked: ReturnType<typeof vi.fn>) {
  const link = document.querySelector("a")!;
  await act(async () => {
    link.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 10, clientY: 10 }));
  });
  const item = await vi.waitFor(() => {
    const found = [...document.querySelectorAll('[role="menuitem"]')].find(
      (element) => element.textContent === label,
    );
    if (found === undefined) throw new Error(`no menu item ${label}`);
    return found as HTMLElement;
  });
  // The menu takes pointer clicks from the frame after it opens, so the click repeats until one counts.
  await vi.waitFor(() => {
    item.click();
    expect(picked).toHaveBeenCalled();
  });
}

it("opens a linked thread in a new pane or a new tab from the right-click menu", async () => {
  await render(
    <PaneCellContext
      value={{ paneId: "pane-1", focused: true, multi: true, threadRef: HERE, narrow: false }}
    >
      <Link />
    </PaneCellContext>,
  );
  await rightClickAndPick("Open in new pane", opened.pane);
  expect(opened.pane).toHaveBeenCalledWith(expect.anything(), LINKED, "pane-1", HERE);
  await rightClickAndPick("Open in new tab", opened.tab);
  expect(opened.tab).toHaveBeenCalledWith(expect.anything(), LINKED);
});
