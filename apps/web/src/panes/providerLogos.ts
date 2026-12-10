import { useReadoutSettingsStore } from "./readoutSettings";
import "./providerLogos.css";

/** The sidebar and the panes have no parent of their own, so the page carries the setting. */
export function startProviderLogoSetting(): void {
  if (typeof document === "undefined") return;
  const apply = (hide: boolean) =>
    document.documentElement.toggleAttribute("data-hide-provider-logos", hide);
  apply(useReadoutSettingsStore.getState().hideProviderLogos);
  useReadoutSettingsStore.subscribe((settings) => apply(settings.hideProviderLogos));
}
