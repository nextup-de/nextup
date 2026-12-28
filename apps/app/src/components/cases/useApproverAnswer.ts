"use client";
// What an approver types in "Your move" and how it is sent (ApproverMove draws it). The state is here and not in the forms: Cancel closes a form,
// and what was typed for the no is still there when it opens again. The answer names the run, the step and the revision the page showed.
import { useRef, useState } from "react";
import { useShell, useWorkspace } from "@/components/workspace/contexts";
import { BACK_REASON_MIN, CONDITIONS_MAX, PRESENT_MAX } from "@/features/approvals/types";
import type { NoCategory } from "@/features/cases/no";
import type { ReducedCase } from "@/features/cases/reducer";
import { dayOfDate, noSheet } from "@/features/cases/sheets";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import { answerApprovalAction, type ApprovalAnswerInput } from "@/server/actions/approvals";
import { DAY_MS } from "@/lib/utils/time";

/** The step the viewer answers, as the page showed it. */
export type MyStep = { runId: string; stepId: string; dueRev: number; parallel: boolean };
/** The answers that need words first. */
export type WordsKind = "conditions" | "back" | "refuse";
type Answer = { approvalAnswer: ApprovalAnswerInput["approvalAnswer"] } & Partial<ApprovalAnswerInput>;
type NoSheet = ReturnType<typeof noSheet>;

const DONE: Record<Answer["approvalAnswer"], MessageKey> = {
  yes: "approvals.approve", conditions: "approvals.approveConditions", back: "approvals.sendBack", no: "approvals.refuse",
};

export function useApproverAnswer(c: ReducedCase, mine: MyStep, council: boolean) {
  const { S, tenant } = useWorkspace();
  const { showToast } = useShell();
  const t = useT();
  // One id for this form's submit: a double click and a retry after a lost answer are one answer, the second one read back by the server.
  const requestId = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<WordsKind | null>(null);
  const [text, setText] = useState("");
  const [present, setPresent] = useState("");
  const [category, setCategory] = useState<NoCategory | null>(null);
  const [changeIf, setChangeIf] = useState("");
  const [date, setDate] = useState("");
  const [sent, setSent] = useState(false);
  const [today] = useState(() => new Date());

  const seen = present.trim() === "" ? null : Number(present);
  const presentOk = !council || seen === null || (Number.isInteger(seen) && seen >= 0 && seen <= PRESENT_MAX);
  const revisitDay = date === "" ? null : dayOfDate(date, S.clock, today, S.day) ?? Number.NaN;
  const no = noSheet(c, S.rules, S.day, { category, reason: text, changeIf, revisitDay }, []);

  const send = async (answer: Answer) => {
    if (sent || !presentOk) return;
    setSent(true); // one answer per form: a second click is not a second answer
    setError(null);
    requestId.current ??= crypto.randomUUID();
    const step = { runId: mine.runId, stepId: mine.stepId, dueRev: mine.dueRev, requestId: requestId.current };
    try {
      const done = await answerApprovalAction(tenant.slug, c.id, { ...step, ...(council && seen !== null ? { present: seen } : {}), ...answer });
      if (done.ok) showToast(t(DONE[answer.approvalAnswer]));
      else { setError(done.error); setSent(false); }
    } catch {
      setError(t("floor.offline")); // the answer may or may not have arrived: the same request id asks the server to settle it once
      setSent(false);
    }
  };

  return {
    error, sent, presentOk, kind, text, setText, present, setPresent,
    /** The reasoned no: the sheet's own rules, and what is typed for it. */
    no, category, setCategory, changeIf, setChangeIf, date, setDate, revisitDay,
    /** The first date a second look may be asked for. */
    tomorrow: new Date(today.getTime() + DAY_MS).toISOString().slice(0, 10),
    ready: kind !== null && wordsReady(kind, text.trim(), mine.parallel, no),
    open: (next: WordsKind) => { setKind(next); setText(""); },
    close: () => setKind(null),
    approve: () => void send({ approvalAnswer: "yes" }),
    confirm: () => {
      const answer = kind && answerOf(kind, text.trim(), mine.parallel, no);
      if (answer) void send(answer);
    },
  };
}
export type ApproverAnswer = ReturnType<typeof useApproverAnswer>;

/** `returns`: a parallel run's no returns the idea to its raiser, so a reason is all it needs. */
function wordsReady(kind: WordsKind, words: string, returns: boolean, no: NoSheet): boolean {
  if (kind === "conditions") return words.length >= 1 && words.length <= CONDITIONS_MAX;
  if (kind === "back" || returns) return words.length >= BACK_REASON_MIN;
  return no.ok;
}

function answerOf(kind: WordsKind, words: string, returns: boolean, no: NoSheet): Answer | null {
  if (kind === "conditions") return { approvalAnswer: "conditions", conditions: words };
  if (kind === "back") return { approvalAnswer: "back", reason: words };
  if (returns) return { approvalAnswer: "no", reason: words };
  const sheet = no.payload();
  if (!sheet || sheet.category === undefined) return null;
  const { reason, changeIf, revisitDay } = sheet;
  return {
    approvalAnswer: "no", reason, category: sheet.category as ApprovalAnswerInput["category"],
    ...(changeIf ? { changeIf } : {}), ...(revisitDay !== undefined ? { revisitDay } : {}),
  };
}
