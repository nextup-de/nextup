// The pure pieces of the console's Jira connector (docs/plans/2026-10-29_jira-in-app.md, "Admin page"): the
// form's values -> JiraSettings and back. No next/*, no database - the actions and the page call these.
import { STEP_COLUMNS, type StepColumn } from "@/features/projects/types";
import { parseJiraSettings, type JiraSettingsResult } from "@/features/integrations/jira/settings";
import { asObjectLike, textOr } from "@/lib/utils/guards";

/** What the page sends. The token is the only secret: empty means "keep the one that is saved". */
export type JiraForm = {
  flavor: string;
  siteUrl: string;
  email: string;
  token: string;
  projectKey: string;
  epicTypeId: string;
  stepTypeId: string;
  autoEpic: boolean;
  pullNewIssues: boolean;
  pullComments: boolean;
  /** Column -> Jira status id; empty = pick the transition by status category. */
  statusFor: Record<StepColumn, string>;
};

export const emptyStatusFor = (): Record<StepColumn, string> => ({ todo: "", doing: "", blocked: "", done: "" });

const str = (v: unknown, max = 300): string => textOr(v).slice(0, max);

/** Read what a client sent. Anything of the wrong type becomes empty or false; the settings parser has the final say. */
export function readJiraForm(raw: unknown): JiraForm {
  const r = asObjectLike(raw);
  const sf = asObjectLike(r.statusFor);
  const statusFor = emptyStatusFor();
  for (const c of STEP_COLUMNS) statusFor[c] = str(sf[c], 20).trim();
  return {
    flavor: str(r.flavor, 10) || "cloud",
    siteUrl: str(r.siteUrl), email: str(r.email, 200), token: str(r.token, 500).trim(),
    projectKey: str(r.projectKey, 20), epicTypeId: str(r.epicTypeId, 20), stepTypeId: str(r.stepTypeId, 20),
    autoEpic: r.autoEpic === true, pullNewIssues: r.pullNewIssues === true, pullComments: r.pullComments === true,
    statusFor,
  };
}

/**
 * The form as JiraSettings. `forTest` fills a missing issue type with "0": the connection test is what
 * fetches the types, so it must be runnable before they are chosen. `flavor` is "cloud" or "dc" (Data Center needs no email); any other is refused.
 */
export function settingsFromForm(f: JiraForm, opts: { forTest?: boolean } = {}): JiraSettingsResult {
  if (f.flavor !== "cloud" && f.flavor !== "dc") return { ok: false, errors: ['flavor must be "cloud" or "dc".'] };
  const fill = (id: string) => (opts.forTest && !id.trim() ? "0" : id);
  return parseJiraSettings({
    flavor: f.flavor, siteUrl: f.siteUrl, email: f.email, projectKey: f.projectKey,
    epicTypeId: fill(f.epicTypeId), stepTypeId: fill(f.stepTypeId),
    autoEpic: f.autoEpic, pullNewIssues: f.pullNewIssues, pullComments: f.pullComments,
    statusFor: f.statusFor,
  });
}

/** The form's starting values from saved settings (a row that does not parse gives the defaults). */
export function formFromSettings(raw: unknown): Omit<JiraForm, "token"> {
  const parsed = parseJiraSettings(raw);
  const base = { flavor: "cloud", siteUrl: "", email: "", projectKey: "", epicTypeId: "", stepTypeId: "", autoEpic: true, pullNewIssues: false, pullComments: true, statusFor: emptyStatusFor() };
  if (!parsed.ok) {
    // Keep what can be kept of a half-saved row, so the admin corrects it instead of retyping it.
    const r = asObjectLike(raw);
    return { ...base, siteUrl: str(r.siteUrl), email: str(r.email, 200), projectKey: str(r.projectKey, 20) };
  }
  const s = parsed.settings;
  const statusFor = emptyStatusFor();
  for (const c of STEP_COLUMNS) statusFor[c] = s.statusFor?.[c] ?? "";
  return {
    flavor: s.flavor, siteUrl: s.siteUrl, email: s.email, projectKey: s.projectKey,
    epicTypeId: s.epicTypeId, stepTypeId: s.stepTypeId,
    autoEpic: s.autoEpic, pullNewIssues: s.pullNewIssues, pullComments: s.pullComments, statusFor,
  };
}
