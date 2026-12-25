"use client";
// The decision log while the dev panel's Demo data switch is on: lines built from this tab's sample data.
// With the switch off it shows what the server rendered.
import { useLook } from "@/components/workspace/contexts";
import { canOpen } from "@/components/workspace/derive";
import { sampleDecisionLines } from "@/features/demo/sample-decisions";
import { useT } from "@/i18n/client";
import { DecisionLog, type DecisionFilters } from "./DecisionLog";

type Props = { base: string; page: number; pageSize: number; filters: DecisionFilters; projectsOn: boolean; children: React.ReactNode };

export function SampleDecisions({ base, page, pageSize, filters, projectsOn, children }: Props) {
  const look = useLook();
  const t = useT();
  if (!look.sampleData) return <>{children}</>;
  const all = sampleDecisionLines(look.D.cases.filter((c) => canOpen(look, c)), look.S, look.seed.roles ?? [], filters, look.f);
  const lines = all.slice((page - 1) * pageSize, page * pageSize);
  const filtered = filters.period !== "all" || filters.answer !== "" || filters.project !== "" || filters.q !== "";
  return <DecisionLog t={t} base={base} page={page} pageSize={pageSize} filters={filters} projectsOn={projectsOn} lines={lines} total={all.length} filtered={filtered} />;
}
