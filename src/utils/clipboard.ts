/**
 * Copies text to the system clipboard with a DOM textarea fallback so copy buttons
 * work reliably on non-HTTPS origins (e.g., LAN/HTTP testing) and inside focus-trapped modals.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard?.writeText &&
    (typeof window === "undefined" || window.isSecureContext !== false)
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback below.
    }
  }

  if (typeof document === "undefined" || !document.body) {
    return false;
  }

  const isHtmlElement = (node: unknown): node is HTMLElement =>
    typeof HTMLElement !== "undefined" && node instanceof HTMLElement;

  const activeDialog = isHtmlElement(document.activeElement)
    ? document.activeElement.closest('[role="dialog"]')
    : null;
  const host = isHtmlElement(activeDialog) ? activeDialog : document.body;
  const previouslyFocused = isHtmlElement(document.activeElement)
    ? document.activeElement
    : null;

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "-9999px";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";

  host.appendChild(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
    previouslyFocused?.focus({ preventScroll: true });
  }
}
