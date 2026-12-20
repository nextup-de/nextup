// Small checks on DOM events. Pure apart from reading the event target.

/** The key went to a field the person types in, so a page shortcut must not take it. */
export const isTyping = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
