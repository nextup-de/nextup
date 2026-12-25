"use client";
// The rows of Settings -> Approvals while they are edited: the rules, the councils and whether the review is on. The other
// fields are plain form fields; the save reads all of them from the form.
import { useState } from "react";
import type { ApprovalConfig } from "@/features/approvals/types";

/**
 * A council as the page shows it: `firstDate` is its first meeting as an ISO date, `nextDate` the next meeting on or after
 * today (null for a new one).
 */
export type CouncilView = ApprovalConfig["councils"][number] & { firstDate: string; nextDate: string | null };

export type RuleRow = { key: number; id: string; approver: string; route: string; minEur: string };
export type CouncilRow = {
  key: number; id: string; name: string; members: string[]; secretary: string; every: string; first: string; next: string | null;
};
export type Rows<R> = { rows: R[]; patch: (key: number, change: Partial<R>) => void; add: () => void; remove: (key: number) => void };

const ruleRow = (rule: ApprovalConfig["rules"][number], key: number): RuleRow => ({
  key, id: rule.id, route: rule.routeKey ?? "", minEur: rule.minEur === null ? "" : String(rule.minEur),
  approver: rule.kind === "council" ? `council:${rule.councilId ?? ""}` : `role:${rule.roleId ?? ""}`,
});
const councilRow = (c: CouncilView, key: number): CouncilRow => ({
  key, id: c.id, name: c.name, members: c.memberRoleIds, secretary: c.secretaryRoleId, every: String(c.everyDays), first: c.firstDate, next: c.nextDate,
});
const newRule = (key: number): RuleRow => ({ key, id: "", approver: "", route: "", minEur: "" });
const newCouncil = (key: number): CouncilRow => (
  { key, id: `new-${key}`, name: "", members: [], secretary: "", every: "10", first: "", next: null }
);

function useRows<R extends { key: number }>(initial: () => R[], blank: (key: number) => R, nextKey: () => number): Rows<R> {
  const [rows, setRows] = useState<R[]>(initial);
  return {
    rows,
    patch: (key, change) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r))),
    add: () => { const key = nextKey(); setRows((all) => [...all, blank(key)]); },
    remove: (key) => setRows((all) => all.filter((r) => r.key !== key)),
  };
}

export function useApprovalsForm(config: ApprovalConfig, councils: CouncilView[]) {
  const [reviewOn, setReviewOn] = useState(config.review.on);
  // Row keys: the stored rows take their place in the list, a row added in the browser takes the next number from `seq`.
  const [seq, setSeq] = useState(1000);
  const nextKey = () => { setSeq(seq + 1); return seq; };
  return {
    reviewOn, setReviewOn,
    rules: useRows(() => config.rules.map(ruleRow), newRule, nextKey),
    councils: useRows(() => councils.map(councilRow), newCouncil, nextKey),
  };
}
