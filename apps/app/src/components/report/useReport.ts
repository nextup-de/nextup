"use client";
// The state of the report dialog: what is typed and picked, the screenshot taken before it opens, and sending it.
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { ReportResult } from "@/server/actions/tickets";
import { installCapture, recentErrors, recentFailures, recentPages, recordPage, takeScreenshot } from "./capture";

export type Kind = "bug" | "idea" | "question";
export type Impact = "blocks" | "annoying" | "cosmetic";

type Options = { submit: (input: unknown) => Promise<ReportResult>; team: boolean; screenshotsAllowed?: () => Promise<boolean> };

export function useReport({ submit, team, screenshotsAllowed }: Options) {
  const [open, setOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const [withShot, setWithShot] = useState(true);
  const [shotsOk, setShotsOk] = useState(true);
  const [kind, setKind] = useState<Kind>("bug");
  const [impact, setImpact] = useState<Impact>("annoying");
  const [description, setDescription] = useState("");
  const [expected, setExpected] = useState("");
  const [openedBy, setOpenedBy] = useState("");
  const [assignee, setAssignee] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const first = useRef<HTMLTextAreaElement>(null);

  useEffect(() => installCapture(), []);
  const pathname = usePathname();
  useEffect(() => recordPage(pathname), [pathname]);

  const close = useCallback(() => {
    setOpen(false);
    if (sent) {
      setDescription("");
      setExpected("");
      setSent(null);
    }
  }, [sent]);

  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  async function begin() {
    setCapturing(true);
    // Switched off for the company: none is captured and the option is hidden.
    const allowed = screenshotsAllowed ? await screenshotsAllowed().catch(() => false) : true;
    const image = allowed ? await takeScreenshot() : null;
    setCapturing(false);
    setShotsOk(allowed);
    setShot(image);
    setWithShot(image !== null);
    setError(null);
    setSent(null);
    setOpen(true);
  }

  function send(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await submit({
        kind,
        impact,
        description,
        expected: kind === "bug" ? expected : "",
        screenshot: withShot ? shot : null,
        ...(team ? { openedBy, assignee } : {}),
        context: {
          path: location.pathname,
          userAgent: navigator.userAgent.slice(0, 500),
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          consoleErrors: recentErrors(),
          failedRequests: recentFailures(),
          recentPages: recentPages(),
        },
      });
      if (res.ok) setSent(res.data.label);
      else setError(res.error);
    });
  }

  return {
    open, capturing, shot, withShot, setWithShot, shotsOk, kind, setKind, impact, setImpact, description, setDescription,
    expected, setExpected, openedBy, setOpenedBy, assignee, setAssignee, error, sent, pending, first, close, begin, send,
  };
}
