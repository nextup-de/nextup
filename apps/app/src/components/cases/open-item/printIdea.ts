// The idea as the A4 sheet a draft exports (features/ideas/export.ts), in the browser's print dialog: "Save as PDF" there.
import type { ReducedCase } from "@/features/cases/reducer";
import type { IdeaBrief } from "@/features/ideas/brief";
import { exportHtml } from "@/features/ideas/export";
import { ideaExport } from "@/features/ideas/idea-export";

/** The new window needs a moment to lay the sheet out before the dialog opens. */
const LAYOUT_MS = 300;

/** Nothing happens when the browser blocks the window. */
export function printIdea(c: ReducedCase, brief: IdeaBrief, raisedOn: string): void {
  const sheet = window.open("", "_blank");
  if (!sheet) return;
  const idea = ideaExport({ kind: c.kind, title: c.title, fromDept: c.fromDept }, brief, raisedOn, { goesTo: c.assignee || null });
  sheet.document.write(exportHtml(idea));
  sheet.document.close();
  sheet.focus();
  setTimeout(() => sheet.print(), LAYOUT_MS);
}
