// Each right panel that is beside a chat, and how it takes half of the row they share.
const halveByHost = new Map<HTMLElement, () => void>();

/** Called by the stock width hook of the right panel (hunk set `c7-even-panels`). */
export function registerEvenPanel(host: HTMLElement, halve: () => void): () => void {
  halveByHost.set(host, halve);
  return () => {
    if (halveByHost.get(host) === halve) halveByHost.delete(host);
  };
}

/** Each open right panel takes half of its pane. One that fills its pane keeps its size. */
export function evenPanels(): void {
  for (const [host, halve] of halveByHost) {
    if (host.isConnected && host.clientWidth > 0) halve();
  }
}
