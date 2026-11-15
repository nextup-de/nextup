// What the Development tool may keep and which event is its own (plan DEV, D15). Pure.
import type { DevAnswer, DevConnectDetail, DevFacts } from "@/features/github/types";

/** Facts kept for one scope (company, project, repository): never shown under another. */
export type Kept = { scope: string; facts: DevFacts };

export const scopeOf = (company: string, projectId: string, repositoryUrl: string): string => `${company}\u0000${projectId}\u0000${repositoryUrl.toLowerCase()}`;

/**
 * The facts to keep after an answer. A successful read replaces them; offline keeps the old ones only for the same scope; every other
 * answer (no access, disconnected, flag off, no repository) clears them at once.
 */
export function keepAfter(prev: Kept | null, answer: DevAnswer, scope: string): Kept | null {
  if (answer.state === "ok") return { scope, facts: answer.facts };
  if (answer.state === "offline" && prev && prev.scope === scope) return prev;
  return null;
}

/** The dialog event is for this tool only when project, page and tool all match (D15). */
export const connectIsMine = (detail: Partial<DevConnectDetail> | null | undefined, mine: DevConnectDetail): boolean =>
  !!detail && detail.projectId === mine.projectId && detail.pageId === mine.pageId && detail.toolId === mine.toolId;

/** What Make it a step puts into the dialog: the finding's text as the title, its severity and address in the note (D9). */
export const findingPreset = (finding: { text: string; severity: string; url: string }): { title: string; note: string } => ({ title: finding.text, note: `${finding.severity} · ${finding.url}` });
