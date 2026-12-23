"use client";
// One measure check's state and moves: the number being typed, its note and impact figures, a file import, sending a
// number back with a reason, and confirming it. Each move is one project.* event, asked of the rules first.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAct, useShell, useWorkspace } from "@/components/workspace/contexts";
import { newId, type EventPayload } from "@/features/cases/events";
import { parseKpiCsv } from "@/features/projects/measure-import";
import type { MeasureImpact } from "@/features/projects/measure-source";
import type { CheckDue, Measure, ReducedProject } from "@/features/projects/types";
import { verdictOf } from "@/features/projects/verdict";
import { fmtNumber } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { appendEventAction } from "@/server/actions/events";
import { importMeasuresAction, type ImportCode } from "@/server/actions/measures";
import { useRights, useSend } from "./parts";
import { IMPACT_FIELDS, num } from "./measureInput";

const IMPORT_ERR: Record<ImportCode | "errors.badInput", "projects.importErr_tooLarge" | "projects.importErr_noRows" | "projects.importErr_noMetric" | "projects.importErr_notAllowed" | "projects.importErr_closedCheck" | "errors.badInput"> = {
  "too-large": "projects.importErr_tooLarge",
  "no-rows": "projects.importErr_noRows",
  "no-metric": "projects.importErr_noMetric",
  "not-allowed": "projects.importErr_notAllowed",
  "closed-check": "projects.importErr_closedCheck",
  "errors.badInput": "errors.badInput",
};

export type MeasureCheckState = ReturnType<typeof useMeasureCheck>;

export function useMeasureCheck(p: ReducedProject, c: CheckDue) {
  const { S, f, serverMode, tenant, seed } = useWorkspace();
  const act = useAct();
  const { showToast } = useShell();
  const t = useT();
  const locale = useLocale();
  const r = useRights(p);
  const send = useSend(p);
  const router = useRouter();
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [impact, setImpact] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [sendingBack, setSendingBack] = useState(false);
  const [backWhy, setBackWhy] = useState("");
  const [importMsg, setImportMsg] = useState<string[]>([]);
  const m = p.measures.find((x) => x.check === c.check);
  // A number that was sent back is not a result: the lead enters the check again.
  const resultStands = m !== undefined && !m.sentBack;
  const lastQuestion = m?.questions[m.questions.length - 1];
  const unit = p.baseline && !p.baseline.none && p.baseline.unit ? " " + p.baseline.unit : "";
  const isOpen = S.day >= c.opensDay;
  const mayRecord = isOpen && !resultStands && r.measure(c.check);
  // One date per row (DESIGN_RULES §9): when it opens before that, when it is due while it waits for its number, none once a number stands.
  const date = !isOpen ? t("projects.checkOpens", { day: f(c.opensDay) }) : !resultStands ? t("projects.checkDue", { day: f(c.dueDay) }) : null;
  const canConfirm = resultStands && !m.confirmed && r.confirm(c.check);
  const stands = resultStands ? m : null; // the number that stands, once one does
  const v = num(value);
  const preview = v !== null ? verdictOf(p.baseline, v, S.rules.tolerancePct) : null;
  const label = (userId: string | null, fallback: string) => seed.seats.find((s) => s.userId === userId)?.label ?? fallback;

  const impactOf = (): MeasureImpact | null | "bad" => {
    const out: MeasureImpact = {};
    for (const [key] of IMPACT_FIELDS) {
      const raw = impact[key] ?? "";
      if (raw.trim() === "") continue;
      const n = num(raw);
      if (n === null || n < 0) return "bad";
      out[key] = n;
    }
    return Object.keys(out).length ? out : null;
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const figures = serverMode ? impactOf() : null;
    if (figures === "bad") { showToast(t("projects.impactBad")); return; }
    const source = { kind: "typed" as const, ...(note.trim() ? { note: note.trim() } : {}) };
    const payload: EventPayload = { check: c.check, value: v ?? Number.NaN, source, ...(figures ? { impact: figures } : {}), ...(m?.sentBack && m.eventId ? { measureEventId: m.eventId } : {}) };
    const went = send("project.measured", payload, () => {
      if (!serverMode) { act.project.measure(p.id, c.check, v as number, note.trim()); return; }
      void appendEventAction({ slug: tenant.slug, id: newId("e"), type: "project.measured", target: p.id, payload }).then((res) => {
        if (res.ok) router.refresh(); else showToast(res.error);
      });
    });
    if (went) { setValue(""); setNote(""); setImpact({}); }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    let text: string;
    try { text = await file.text(); } catch { setImportMsg([t("projects.importErr_unreadable")]); return; }
    const lineErrors = parseKpiCsv(text).errors.map((e) => t("projects.importLineError", { line: e.line, reason: e.reason }));
    const res = await importMeasuresAction(tenant.slug, p.id, c.check, { name: file.name, text });
    if (res.ok) {
      setImportMsg([t("projects.importOk", { value: fmtNumber(res.data.value, locale), date: res.data.date }), ...lineErrors]);
      router.refresh();
    } else {
      setImportMsg([t(IMPORT_ERR[res.error]), ...lineErrors]);
    }
  };

  const sendBack = (x: Measure) => {
    const why = backWhy.trim();
    if (!why) return;
    const payload: EventPayload = { check: x.check, why, ...(x.eventId ? { measureEventId: x.eventId } : {}) };
    const went = send("project.measure.questioned", payload, () => {
      if (!serverMode) { act.project.question(p.id, x.check, why); return; }
      void appendEventAction({ slug: tenant.slug, id: newId("e"), type: "project.measure.questioned", target: p.id, payload }).then((res) => {
        if (res.ok) router.refresh(); else showToast(res.error);
      });
    });
    if (went) { setSendingBack(false); setBackWhy(""); }
  };

  // One click (Kevin, 16 Nov 2026): the button's title says what confirming means.
  const confirm = (x: Measure) => {
    const payload: EventPayload = { check: x.check, ...(x.eventId ? { measureEventId: x.eventId } : {}) };
    send("project.measure.confirmed", payload, () => {
      if (!serverMode) { act.project.confirmMeasure(p.id, x.check, x.eventId); return; }
      void appendEventAction({ slug: tenant.slug, id: newId("e"), type: "project.measure.confirmed", target: p.id, payload }).then((res) => {
        if (res.ok) router.refresh(); else showToast(res.error);
      });
    });
  };

  return {
    value, setValue, note, setNote, impact, setImpact, importing, setImporting, sendingBack, setSendingBack, backWhy, setBackWhy, importMsg,
    m, stands, lastQuestion, unit, isOpen, mayRecord, date, canConfirm, v, preview, label, submit, importFile, sendBack, confirm,
  };
}
