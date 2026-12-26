// How a part of the idea opens: a double-click (nothing changes on hover), the caret after its text, and whether
// it is open on its own (with its own Cancel and Save) rather than with Edit for all.
import type { IdeaEditor, Part } from "./useIdeaEditor";

/** Focus a field that just opened with the caret after its text, so editing continues where it ends. */
export const focusEnd = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.focus();
  el.setSelectionRange(el.value.length, el.value.length);
};

/** A double-click opens the part (nothing changes on hover). */
export const dbl = (ed: IdeaEditor, k: Part, hint: string) => (ed.can && !ed.editing(k) ? { title: hint, onDoubleClick: () => ed.begin(k) } : {});

/** Open on its own, not with Edit for all: the part draws its own Cancel and Save. */
export const own = (ed: IdeaEditor, k: Part) => ed.editing(k) && !ed.all || undefined;
