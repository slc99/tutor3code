import "~/index.css";

import { createMemoryHistory } from "@tanstack/react-router";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { collectAssistantCitations } from "@t3tools/shared/assistantCitations";
import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import { useComposerDraftStore } from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
  type FakeThread,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";
import { usePaneStore } from "./paneStore";
import { createInitialLayout } from "./paneTree";
import { DEFAULT_READOUT_SETTINGS, useReadoutSettingsStore } from "./readoutSettings";

vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver: driver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, driver) };
});
vi.mock(import("~/lib/t3ProjectFileDefaults"), () => ({
  readT3ProjectFile: () => Promise.resolve(null),
  peekT3ProjectFile: () => undefined,
}));
vi.mock(import("~/rpc/requestLatencyState"), async (original) => ({
  ...(await original()),
  trackRpcRequestSent: () => {},
}));

function setup(threads: Parameters<typeof installFakeEnvironment>[0]) {
  usePaneStore.setState({ layout: createInitialLayout(), lastRouteKey: null, fillingPaneIds: [] });
  useReadoutSettingsStore.setState(DEFAULT_READOUT_SETTINGS);
  useComposerDraftStore.setState({
    draftsByThreadKey: {},
    draftThreadsByThreadKey: {},
    logicalProjectDraftThreadKeyByLogicalProjectKey: {},
    promotedDraftRedirects: {},
  });
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  return installFakeEnvironment(threads);
}

const REPLY = `The arm homes before every task because the driver resets its zero on reconnect. That reset is logged, so we can check it.

So the jump you saw at 14:02 is probably the homing move, not a planning bug.

Three things point that way:

- The jump starts within 200 ms of a \`reconnect\` line in the driver log.
- The planner's own trace shows no new plan at that moment.
- It happens on the first task after a reboot only.

\`\`\`sh
tip logs zoommie --since 14:00 | grep reconnect
\`\`\`

| Time | Event | Source |
| --- | --- | --- |
| 14:02:11 | reconnect | driver |
| 14:02:11 | home start | arm |
| 14:02:14 | task start | planner |

If that holds, the fix is to home once at startup instead of at each task.`;

/** Two turns, numbered 11 and 12 as in a longer thread. */
function conversation(): FakeThread {
  const thread = threadWithHistory("passages", 2);
  const questions = [
    "Why does the arm jump at the start of a task?",
    "The jump was at 14:02 on zoommie. Logs are on the box.",
  ];
  const answers = [
    "Let me look at the driver log and the planner trace from that run first.",
    REPLY,
  ];
  return {
    ...thread,
    title: "Arm jump at task start",
    runs: thread.runs.map((run, turn) => ({ ...run, ordinal: turn + 11 })),
    items: thread.items.map((item, index) =>
      "text" in item
        ? { ...item, text: (index % 2 === 0 ? questions : answers)[Math.floor(index / 2)]! }
        : item,
    ),
  };
}

const editor = () => document.querySelector<HTMLElement>('[data-testid="composer-editor"]')!;
const block = (ref: string) => document.querySelector<HTMLElement>(`[data-passage-ref="${ref}"]`);

it("numbers the blocks of replies, and ^12b and a click quote a block", async () => {
  const thread = conversation();
  using _environment = setup([thread]);
  await page.viewport(1100, 820);
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${thread.id}`] }),
  );
  await router.load();
  await using _app = await render(<AppRoot router={router} />, { router: false });
  await expect.element(page.getByText("If that holds", { exact: false })).toBeVisible();

  await vi.waitFor(() => expect(block("12a")).not.toBeNull());
  // The earlier turn's reply is 11, the last one 12; list items and table rows count one each.
  expect(block("11a")?.textContent).toContain("Let me look");
  expect(block("12b")?.textContent).toContain("So the jump you saw");
  expect(block("12d")?.textContent).toContain("200 ms");
  expect(block("12g")?.textContent).toContain("tip logs zoommie");
  expect(block("12h")?.textContent).toContain("reconnect");
  expect(block("12k")?.textContent).toContain("If that holds");

  // While "^12b" is typed, the chat marks the block.
  editor().focus();
  await userEvent.keyboard("^12b");
  await vi.waitFor(() => expect(block("12b")?.hasAttribute("data-passage-target")).toBe(true));

  // A space turns it into the stock quote chip of that block.
  await userEvent.keyboard(" I think you made the wrong assumption");
  await vi.waitFor(() => expect(block("12b")?.hasAttribute("data-passage-target")).toBe(false));
  const draft = Object.values(useComposerDraftStore.getState().draftsByThreadKey)[0];
  expect(draft?.prompt).toMatch(
    /^\[Assistant quote\]\(t3-citation:\/\/v1\/.+\) I think you made the wrong assumption$/,
  );
  expect(collectAssistantCitations(draft!.prompt)[0]?.citation.text).toBe(
    "So the jump you saw at 14:02 is probably the homing move, not a planning bug.",
  );

  // A range: ^d-f marks three list items of the latest reply.
  await userEvent.keyboard(" and ^d-f");
  await vi.waitFor(() =>
    expect(
      ["12d", "12e", "12f"].map((ref) => block(ref)?.hasAttribute("data-passage-target")),
    ).toEqual([true, true, true]),
  );
  await userEvent.keyboard(" ");
  await vi.waitFor(() => {
    const prompt = Object.values(useComposerDraftStore.getState().draftsByThreadKey)[0]!.prompt;
    expect(collectAssistantCitations(prompt).map(({ citation }) => citation.text)).toEqual([
      "So the jump you saw at 14:02 is probably the homing move, not a planning bug.",
      expect.stringMatching(/^The jump starts within 200 ms[\s\S]*after a reboot only\.$/),
    ]);
  });

  // A click on the number of the code block quotes it.
  document.querySelector<HTMLElement>('[data-passage-for="12g"]')!.click();
  await vi.waitFor(() => {
    const prompt = Object.values(useComposerDraftStore.getState().draftsByThreadKey)[0]!.prompt;
    expect(collectAssistantCitations(prompt).at(-1)?.citation.text).toContain("tip logs zoommie");
  });

  // Cmd+Shift+@ (Shift+2 by its place on the keyboard) hides the numbers, and shows them again.
  await userEvent.keyboard("{ControlOrMeta>}{Shift>}2{/Shift}{/ControlOrMeta}");
  await vi.waitFor(() => expect(document.querySelector("[data-passage-gutter]")).toBeNull());
  expect(useReadoutSettingsStore.getState().passageNumbers).toBe(false);
  await userEvent.keyboard("{ControlOrMeta>}{Shift>}2{/Shift}{/ControlOrMeta}");
  await vi.waitFor(() => expect(block("12b")).not.toBeNull());
});
