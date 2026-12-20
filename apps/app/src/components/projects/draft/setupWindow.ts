// What the Set up window (SetupDialog) works with: the roles it asks, the pages it proposes, and its own rows.
import type { InviteRole, ProjectPage, ToolKind } from "@/features/projects/types";
import type { MessageKey } from "@/i18n";

/** Who the window asks: the sponsor is asked on the draft's Team step. */
export const ROLES: readonly InviteRole[] = ["colead", "member", "follower"];
/** The pages it proposes; the rest are one click away. */
export const PROPOSED = new Set(["steps", "plan", "results"]);

export type SetupPage = Pick<ProjectPage, "title" | "icon"> & { key: string; pageId?: string; kinds: ToolKind[] };
export type Guest = { userId: string; name: string; role: InviteRole };

export const toolKey = (kind: ToolKind, description = false) => `projectPages.tool${kind[0].toUpperCase()}${kind.slice(1)}${description ? "Description" : ""}` as MessageKey;
