// The Development tool's facts in demo mode (plan DEV, D8): a repository shaped like the Paper frame, whose pull requests carry the
// keys of the project's first steps, so linking a step works for any demo project. Pure: the project and the clock in, facts out.
import { projectRepo } from "@/features/github/repo";
import type { DevAnswer, DeploymentFact, PullFact } from "@/features/github/types";
import { stepKey } from "@/features/projects/list-view";
import type { ReducedProject } from "@/features/projects/types";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export function demoDev(p: Pick<ReducedProject, "links" | "steps">, now: Date = new Date()): DevAnswer {
  const repo = projectRepo(p);
  if (!repo) return { state: "not-configured", reason: "repository" };
  const at = (ago: number): string => new Date(now.getTime() - ago).toISOString();
  const keys = p.steps.filter((s) => !s.dropped).slice(0, 4).map(stepKey);
  const key = (index: number): string => keys[index] ?? "";
  const slug = (index: number): string => (key(index) ? key(index).toLowerCase() + "-" : "");
  const pull = (number: number, index: number, title: string, branch: string, patch: Partial<PullFact>): PullFact => ({
    number, title: key(index) ? `${key(index)} ${title}` : title, author: "K. Schmid", branch: `${slug(index)}${branch}`, base: "main", state: "review",
    url: `${repo.url}/pull/${number}`, openedAt: at(DAY), mergedAt: null, approvals: 0, reviewers: [], checks: [], ...patch,
  });
  const pulls: PullFact[] = [
    pull(42, 0, "Trigger alert from MES stop event", "mes-trigger", {
      approvals: 1, openedAt: at(2 * DAY),
      reviewers: [{ name: "L. Brandt", state: "approved" }, { name: "H. Sander", state: "waiting" }],
      checks: [{ name: "Build", state: "passed", ago: "2 min" }, { name: "Tests", state: "passed", ago: "4 min" }],
    }),
    pull(40, 1, "Per-line alert thresholds", "line-thresholds", {
      state: "failing", author: "L. Brandt", approvals: 2, openedAt: at(3 * DAY),
      reviewers: [{ name: "K. Schmid", state: "approved" }],
      checks: [{ name: "Build", state: "passed", ago: "1 h" }, { name: "Tests", state: "failed", ago: "1 h" }],
    }),
    pull(43, 2, "SMS gateway retry on timeout", "sms-retry", { state: "draft", author: "You", openedAt: at(HOUR) }),
    pull(38, 3, "Collect last quarter's line-stops", "line-stops", { state: "merged", author: "L. Brandt", approvals: 2, openedAt: at(9 * DAY), mergedAt: at(7 * DAY) }),
  ];
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const deploy = (environment: string, ref: string, when: number): DeploymentFact => ({ environment, ref, state: "success", at: new Date(when).toISOString(), url: `${repo.url}/deployments` });
  const early = (n: number): number => Math.min(monthStart + n * HOUR, now.getTime());
  return {
    state: "ok",
    facts: {
      repository: `${repo.owner}/${repo.name}`, url: repo.url, fetchedAt: now.toISOString(),
      coverage: { pulls: "complete", deployments: "complete", "code-scanning": "complete", dependabot: "complete" },
      pulls,
      deployments: [
        deploy("Staging", "#38", now.getTime() - 2 * HOUR), deploy("Production", "#36", now.getTime() - 3 * DAY),
        deploy("Production", "#34", early(1)), deploy("Staging", "#35", early(2)), deploy("Staging", "#33", early(3)), deploy("Staging", "#32", early(4)),
      ],
      findings: [{ id: "dependabot:12", source: "dependabot", severity: "high", text: "Outdated HTTP library in the SMS client. Fix is in version 2.4.", url: `${repo.url}/security/dependabot/12` }],
    },
  };
}
