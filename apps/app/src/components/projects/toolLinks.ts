// The places a project's links point to: an example address per tool, and a link's short label.
import type { ToolId } from "@/features/projects/views";

const PLACEHOLDER: Partial<Record<ToolId, string>> = {
  jira: "https://yours.atlassian.net/browse/FS-12",
  azure: "https://dev.azure.com/org/project/_workitems/edit/123",
  planner: "https://planner.cloud.microsoft/…",
  teams: "https://teams.microsoft.com/l/channel/…",
  sharepoint: "https://yours.sharepoint.com/sites/…",
};
export const placeholder = (id: ToolId) => PLACEHOLDER[id] ?? "https://…";

/** "teams.microsoft.com/…/field-service-offline": the host and the last part of the path. */
export function shortUrl(url: string): string {
  const [host = url, ...path] = url.replace(/^https?:\/\//i, "").split(/[?#]/)[0].split("/").filter(Boolean);
  const last = path[path.length - 1];
  return !last ? host : path.length > 1 ? host + "/…/" + last : host + "/" + last;
}
