// What the screens may show that no server has: made-up figures, files and attachments for the sample data and the local demo.
// Only the shape; WorkspaceProvider hands the content in, so no screen knows where it comes from.
import type { DecisionFilters, DecisionLine } from "@/features/cases/decision-log";
import type { ReducedCase, State } from "@/features/cases/reducer";
import type { DayFmt } from "@/features/cases/rows";
import type { SeedRole } from "@/features/company/types";
import type { FileRow, FolderAnswer, VersionsAnswer } from "@/features/files/items";
import type { AttachmentRow } from "@/features/integrations/jira/types";
import type { ZiRow } from "@/features/metrics/types";
import type { ReducedProject } from "@/features/projects/types";

/** A project folder kept in this browser's memory, in the shapes server/files answers with. */
export type SampleFiles = {
  list: (path: string) => FolderAnswer;
  versions: (itemId: string) => VersionsAnswer;
  add: (path: string, input: { name: string; size: number; by: string }) => FileRow | null;
  /** False when it is not there (any more). */
  remove: (path: string, itemId: string) => boolean;
};

export type SampleContent = {
  kpis: { company: ZiRow; units: ZiRow[] };
  /** The decision log of the reduced state: the server's reads stored rows, and the sample data is in none. */
  decisionLines: (cases: readonly ReducedCase[], S: State, roles: readonly SeedRole[], filters: DecisionFilters, fmt: DayFmt) => DecisionLine[];
  files: SampleFiles;
  jiraAttachments: (p: Pick<ReducedProject, "sync" | "steps">) => AttachmentRow[];
};
