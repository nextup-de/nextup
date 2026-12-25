// The decision log as its page, its filters and the sample data's lines share it. Types only.
import type { DecisionPeriod } from "./decision-period";

export type DecisionLine = {
  caseId: string; title: string; kind: string; dateLabel: string; answer: "yes" | "no"; reason: string; note: string;
  /** The deciding role's title; null when the desk is unknown ("Manager"). */
  roleTitle: string | null; roleFormer: boolean; personName: string | null;
  project: { id: string; label: string } | null;
};

export type DecisionFilters = { period: DecisionPeriod; answer: "" | "yes" | "no"; project: "" | "with" | "without"; q: string };
