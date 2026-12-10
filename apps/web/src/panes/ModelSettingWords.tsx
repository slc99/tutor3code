import { isReasoningControl } from "@t3tools/client-runtime/model-traits";
import type { ProviderOptionDescriptor } from "@t3tools/contracts";
import { Fragment, type ReactNode } from "react";

import { useComposerRowFree } from "./MinimalComposer";

/**
 * The settings of the model that are on, after its effort: "Fast", "Ultracode", "1M". A setting at
 * its default has no word, and the effort is not one of them. Stock shows icons for the first two.
 */
export function modelSettingWords(input: {
  readonly descriptors: ReadonlyArray<ProviderOptionDescriptor>;
  /** "Fast" or "Ultrafast" when a speed option is on. */
  readonly speedLabel: string | null;
  readonly labelOf: (descriptor: ProviderOptionDescriptor) => string | undefined;
}): ReadonlyArray<string> {
  const words = input.speedLabel === null ? [] : [input.speedLabel];
  const effort = input.descriptors.find((descriptor) => isReasoningControl(descriptor));
  for (const descriptor of input.descriptors) {
    if (descriptor === effort || descriptor.id === "fastMode") continue;
    if (descriptor.type === "boolean") {
      if (descriptor.currentValue === true) words.push(descriptor.label);
      continue;
    }
    const label = input.labelOf(descriptor);
    const option = descriptor.options.find((candidate) => candidate.label === label);
    if (label === undefined || option === undefined || option.isDefault) continue;
    if (option.id !== "default" && !words.includes(label)) words.push(label);
  }
  return words;
}

/** `children` are the stock icons, for the stock composer. */
export function ModelSettingWords({
  words,
  children,
}: {
  words: ReadonlyArray<string>;
  children: ReactNode;
}) {
  if (!useComposerRowFree()) return children;
  return words.map((word) => (
    <Fragment key={word}>
      <span aria-hidden data-composer-control-label>
        ·
      </span>
      <span data-composer-control-label data-model-setting className="max-w-32 truncate">
        {word}
      </span>
    </Fragment>
  ));
}
