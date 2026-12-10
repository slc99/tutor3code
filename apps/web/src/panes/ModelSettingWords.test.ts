import type { ProviderOptionDescriptor } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { modelSettingWords } from "./ModelSettingWords";

const toggle = (id: string, label: string, currentValue: boolean): ProviderOptionDescriptor => ({
  id,
  label,
  type: "boolean",
  currentValue,
});
const select = (id: string, currentValue: string): ProviderOptionDescriptor => ({
  id,
  label: id,
  type: "select",
  currentValue,
  options: [
    { id: "normal", label: "Normal", isDefault: true },
    { id: "big", label: "Big" },
  ],
});
const words = (descriptors: ReadonlyArray<ProviderOptionDescriptor>, speedLabel: string | null) =>
  modelSettingWords({
    descriptors,
    speedLabel,
    labelOf: (descriptor) =>
      descriptor.type === "select"
        ? descriptor.options.find((option) => option.id === descriptor.currentValue)?.label
        : undefined,
  });

describe("modelSettingWords", () => {
  it("names the settings that are on, and not the effort", () => {
    const on = [
      select("effort", "big"),
      toggle("fastMode", "Fast Mode", true),
      toggle("ultracode", "Ultracode", true),
      select("contextWindow", "big"),
    ];
    expect(words(on, "Fast")).toEqual(["Fast", "Ultracode", "Big"]);
  });

  it("has no word for a setting that is off or at its default", () => {
    const off = [
      select("effort", "big"),
      toggle("fastMode", "Fast Mode", false),
      toggle("ultracode", "Ultracode", false),
      select("contextWindow", "normal"),
    ];
    expect(words(off, null)).toEqual([]);
  });
});
