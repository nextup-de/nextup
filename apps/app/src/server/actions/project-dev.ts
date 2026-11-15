"use server";
// The Development tool's facts for a project (plan DEV, D6, D14): the linked repository's pull requests, deployments and findings, read from
// GitHub as the company's App. The viewer and the company come from the session only. Every check runs before the cache is asked and before
// any request leaves: the viewer may read the project, both flags are on, the project links a repository and the company's connection is on
// with its key right now. The answer is the plain DevAnswer and nothing else - no token, no key, no settings, no raw GitHub answer.
// Never throws; a read that goes wrong is `offline`, logged without names.
import { getViewer } from "@/features/auth/session";
import { reduce } from "@/features/cases/reducer";
import { flagsFor } from "@/features/flags";
import { projectRepo } from "@/features/github/repo";
import type { DevAnswer } from "@/features/github/types";
import { hasDatabase } from "@/lib/db/client";
import { loadSeed } from "@/lib/db/companies";
import { githubConnection, githubKey } from "@/lib/db/github";
import { loadLogFor, seedForViewer } from "@/lib/db/viewer-log";
import { githubClient } from "@/server/github/client";

const TTL_MS = 60_000;
const MAX_ENTRIES = 500;

// In memory, per process. Only a successful read is kept; the key names the company, the project, the repository and the connector's
// revision, so a relink, a rotation or a switch cannot serve the previous facts (D14).
const cache = new Map<string, { at: number; answer: DevAnswer }>();
const running = new Map<string, Promise<DevAnswer>>();

const refused = (state: "no-access" | "offline"): DevAnswer => ({ state });

export async function projectDevAction(projectId: string): Promise<DevAnswer> {
  try {
    if (typeof projectId !== "string" || !projectId || projectId.length > 64) return refused("no-access");
    // No database (the local demo): there is no company connection to read through.
    if (!hasDatabase()) return { state: "not-configured", reason: "connector" };
    const viewer = await getViewer();
    if (!viewer) return refused("no-access");

    // 1. The viewer may read the project (the projection check of readerFor in project-files).
    const seed = await loadSeed(viewer.companySlug);
    if (!seed) return refused("no-access");
    const { log, caseIds, projectIds } = await loadLogFor(viewer.companyId, viewer, new Date(), seed);
    if (projectIds && !projectIds.includes(projectId)) return refused("no-access");
    const state = reduce(caseIds && projectIds ? seedForViewer(seed, caseIds, projectIds) : seed, log);
    const project = state.projects.find((p) => p.id === projectId);
    if (!project) return refused("no-access");

    // 2. Both flags, the repository, and the connection as it is now.
    const flags = await flagsFor(viewer.companySlug);
    if (!flags.projectPages || !flags.github) return { state: "not-configured", reason: "disabled" };
    const repo = projectRepo(project);
    if (!repo) return { state: "not-configured", reason: "repository" };
    const connection = await githubConnection(viewer.companyId);
    if (!connection || !connection.on || !connection.hasKey || !connection.settings) return { state: "not-configured", reason: "connector" };
    const pem = await githubKey(viewer.companyId);
    if (!pem) return { state: "not-configured", reason: "connector" };

    // 3. Only now the cache, and then GitHub.
    const key = [viewer.companyId, projectId, `${repo.owner}/${repo.name}`.toLowerCase(), connection.revision].join("\u0000");
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.answer;
    const inflight = running.get(key);
    if (inflight) return await inflight;
    const read = githubClient({
      companyId: viewer.companyId,
      appId: String(connection.settings.appId),
      installationId: String(connection.settings.installationId),
      privateKeyPem: pem,
    }).repoFacts(repo.owner, repo.name).then((answer) => {
      if (answer.state === "ok") {
        if (cache.size >= MAX_ENTRIES) cache.clear();
        cache.set(key, { at: Date.now(), answer });
      }
      return answer;
    }).finally(() => running.delete(key));
    running.set(key, read);
    return await read;
  } catch (err) {
    console.warn("[dev] project read failed:", err instanceof Error ? err.name : "error");
    return refused("offline");
  }
}
