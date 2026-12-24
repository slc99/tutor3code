/**
 * On a Mac, Option+` starts an accent: the text field that has focus shows "`" and holds the keys
 * after it, also when the key press is prevented. The app would move one pane and then stick. For
 * a short time after such a key, a field out of sight has the focus and takes the accent.
 */
const ACCENT_ARRIVES_WITHIN_MS = 60;

let field: HTMLTextAreaElement | null = null;
let timer: number | undefined;

/** A key that can start or follow an accent, with Option as its only other modifier. */
export function isAccentKey(
  event: Pick<KeyboardEvent, "key" | "code" | "altKey" | "metaKey" | "ctrlKey">,
): boolean {
  return (
    event.altKey &&
    !event.metaKey &&
    !event.ctrlKey &&
    (event.key === "Dead" || event.code === "Backquote")
  );
}

/** True while the field out of sight has the focus. The focus of the panes waits for its end. */
export function isAccentHeld(): boolean {
  return field !== null;
}

/** `returnFocus` runs when the accent is gone. One more accent key starts the wait again. */
export function holdAccent(returnFocus: () => void): void {
  if (field === null) {
    field = document.createElement("textarea");
    field.tabIndex = -1;
    field.setAttribute("aria-hidden", "true");
    field.dataset.paneAccentField = "";
    field.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;";
    document.body.append(field);
  }
  field.focus({ preventScroll: true });
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    // A field that loses focus ends its accent, in the page and in the Mac's input system.
    field?.blur();
    field?.remove();
    field = null;
    returnFocus();
  }, ACCENT_ARRIVES_WITHIN_MS);
}
