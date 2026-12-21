// The setup wizard's data (ADM D14). Not a "use server" module: the page and the settings layout
// read the counts on every load, and the step is derived from them, never stored. The wizard has no
// write path of its own; each step's form calls its settings action directly.
import type { SetupCounts, SetupStep } from "@/features/settings/sections";
import { loadSetupCounts } from "@/lib/db/setup-counts";

/** What exists for the company, as setupStep() reads it. */
export function setupCounts(companyId: string): Promise<SetupCounts> {
  return loadSetupCounts(companyId);
}

export type SetupFormStep = Exclude<SetupStep, "done">;
export const SETUP_FORM_STEPS: readonly SetupFormStep[] = ["company", "units", "roles", "routes", "members"];
