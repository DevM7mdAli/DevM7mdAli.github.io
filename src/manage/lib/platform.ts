/** True on macOS / iOS, where the command key is ⌘ rather than Ctrl. */
export const isApplePlatform =
  typeof navigator !== "undefined" &&
  /mac|iphone|ipad|ipod/i.test(
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
      navigator.platform ??
      navigator.userAgent,
  );

/** Display label for the primary modifier key. */
export const modKeyLabel = isApplePlatform ? "⌘" : "Ctrl";

/** ⌘ on Apple platforms, Ctrl elsewhere. */
export function isModKey(e: KeyboardEvent | React.KeyboardEvent) {
  return isApplePlatform ? e.metaKey : e.ctrlKey;
}

/** Ignore global shortcuts while the user is typing in a field. */
export function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}
