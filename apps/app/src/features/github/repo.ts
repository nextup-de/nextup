// A project's repository: the GitHub address the team connected (plan DEV, D5). Pure.
import type { ReducedProject } from "@/features/projects/types";

export type Repo = { owner: string; name: string; url: string };

const OWNER = /^[A-Za-z0-9-]+$/;
const NAME = /^[A-Za-z0-9._-]+$/;

function repoFrom(owner: string | undefined, rawName: string | undefined): Repo | null {
  if (!owner || !rawName) return null;
  const name = rawName.replace(/\.git$/i, "");
  if (!OWNER.test(owner) || !NAME.test(name) || name === "." || name === "..") return null;
  return { owner, name, url: `https://github.com/${owner}/${name}` };
}

/** `https://github.com/owner/name` (with `.git`, a trailing slash or a path after it) or `owner/name`; any other host is null. */
export function repoOf(input: string): Repo | null {
  const text = input.trim();
  if (!text) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) {
    const parts = text.split("/");
    return parts.length === 2 ? repoFrom(parts[0], parts[1]) : null;
  }
  let url: URL;
  try { url = new URL(text); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  if (url.hostname !== "github.com" && url.hostname !== "www.github.com") return null;
  const [owner, name] = url.pathname.split("/").filter(Boolean);
  return repoFrom(owner, name);
}

/** The newest project.linked with system github and no step whose address is readable (D5). Later in the log wins. */
export function projectRepo(p: Pick<ReducedProject, "links">): Repo | null {
  let newest: Repo | null = null;
  for (const link of p.links) {
    if (link.system !== "github" || link.stepId !== null) continue;
    const repo = repoOf(link.url);
    if (repo) newest = repo;
  }
  return newest;
}
