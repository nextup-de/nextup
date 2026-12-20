"use client";
import { useEffect, useState } from "react";
import { useDemo } from "./DemoProvider";

/**
 * Around one case's page: a case the shipped log does not hold (outside the window, VIS/D9) is
 * fetched from the server once and merged into the log; the page renders when that is answered.
 */
export function LoadCase({ caseId, children }: { caseId: string; children: React.ReactNode }) {
  const { S, serverMode, loadCase } = useDemo();
  const present = S.cases.some((c) => c.id === caseId);
  const [answered, setAnswered] = useState<string | null>(null);
  useEffect(() => {
    if (!serverMode || present) return;
    let live = true;
    loadCase(caseId).then(() => live && setAnswered(caseId), () => live && setAnswered(caseId));
    return () => { live = false; };
  }, [serverMode, present, caseId, loadCase]);
  if (serverMode && !present && answered !== caseId) return null;
  return <>{children}</>;
}
