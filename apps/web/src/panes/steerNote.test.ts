import { describe, expect, it } from "vite-plus/test";

import { withoutSteerNote } from "./steerNote";

describe("steerNote", () => {
  it("hides the steer note of a message from an older build", () => {
    const sent =
      'is it marked unpickable\n\n<t3-steer-note>This message arrived while you were still working. Put each answer under "Answer to: ...".</t3-steer-note>';
    expect(withoutSteerNote({ text: sent }).text).toBe("is it marked unpickable");
  });

  it("leaves a message with no note alone", () => {
    const plain = { text: "hello" };
    expect(withoutSteerNote(plain)).toBe(plain);
  });
});
