"use client";
// What the baseline form holds while it is filled in: the number and what it measures, or "no number is possible"
// and why. It lives with the panel, so taking the baseline again starts from what was typed last.
import { useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import type { EventPayload } from "@/features/cases/events";
import type { ReducedProject } from "@/features/projects/types";
import type { BaselineHint } from "@/features/projects/views";
import { useSend } from "./parts";
import { num } from "./measureInput";

export type BaselineFormState = ReturnType<typeof useBaselineForm>;

export function useBaselineForm(p: ReducedProject, hint: BaselineHint | null, onSaved: () => void) {
  const { act } = useDemo();
  const send = useSend(p);
  const [none, setNone] = useState(false);
  const [metric, setMetric] = useState("");
  const [unit, setUnit] = useState("");
  const [value, setValue] = useState("");
  const [better, setBetter] = useState<"up" | "down">("down");
  const [source, setSource] = useState("");
  const [why, setWhy] = useState("");

  const applyHint = () => {
    if (!hint) return;
    setNone(false);
    setMetric(hint.metric);
    setUnit(hint.unit);
    if (hint.better) setBetter(hint.better);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = num(value);
    const payload: EventPayload = none ? { none: true, why: why.trim() } : { metric: metric.trim(), unit: unit.trim(), value: v ?? Number.NaN, better, source: source.trim() };
    const ok = send("project.baseline", payload, () =>
      act.project.baseline(p.id, none ? { none: true, why: why.trim() } : { metric: metric.trim(), unit: unit.trim(), value: v as number, better, source: source.trim() }));
    if (ok) onSaved();
  };
  return { none, setNone, metric, setMetric, unit, setUnit, value, setValue, better, setBetter, source, setSource, why, setWhy, applyHint, submit };
}
