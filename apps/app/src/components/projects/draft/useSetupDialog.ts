"use client";
// The state of the Set up window (SetupDialog): what is changed in it, and Save. Nothing is sent before Save; every change is
// then one event the draft page could send too, asked of the server's rules first.
import { useEffect, useRef, useState } from "react";
import { START_MOVE_DAYS } from "@/features/projects/permissions";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { addablePages, pagesOf } from "@/features/projects/pages";
import { dayOfDate } from "@/features/cases/sheets";
import { dateOfWorkday } from "@/features/clock/calendar";
import type { ReducedProject, ToolKind } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { usePageActs } from "../page/usePageActs";
import { useRights, useSend } from "../parts";
import { PROPOSED, type Guest, type SetupPage } from "./setupWindow";

export type SetupState = ReturnType<typeof useSetupDialog>;

export function useSetupDialog(p: ReducedProject, onClose: () => void) {
  const { act, flag, showToast, S } = useDemo();
  const t = useT();
  const { check } = useRights(p);
  const send = useSend(p);
  const acts = usePageActs(p);
  const agent = flag("agent");
  const there = pagesOf(p, { agent });
  const gone = [...p.removed.map((x) => x.page?.id), ...Object.values(p.merges).map((m) => m.from.id)].filter((id): id is string => !!id);
  const ready: SetupPage[] = addablePages(there, gone, { agent }).map((x) => ({ key: x.id, pageId: x.id, title: x.title, icon: x.icon, kinds: x.tools.map((tool) => tool.kind) }));
  const mayPages = check("project.page.added", { pageId: "probe", title: "-", icon: "doc", tools: [] }).ok;
  const mayInvite = check("project.invited", { userId: "-", role: "member" }).ok;
  // The name, and the start as a date (Paper "KEEP · Set up project · popup", "Set up · 1 start date"): what the lead may change before the
  // start (rights PR #1042). The date is the company's working day, as the No sheet reads one (features/cases/sheets.ts dayOfDate).
  const mayName = check("project.renamed", { title: p.title }).ok;
  const mayStart = p.startDay !== null && check("project.start.moved", { dueDay: S.day + 1, why: "-" }).ok;
  const [title, setTitle] = useState(p.title);
  const [today] = useState(() => new Date());
  const isoOf = (day: number): string => {
    if (S.clock.mode === "workdays") { try { return dateOfWorkday(day, S.clock.calendar); } catch { /* no working day: fall through */ } }
    const d = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate(), 12) + (day - S.day) * 864e5);
    return d.toISOString().slice(0, 10);
  };
  const [startIso, setStartIso] = useState(p.startDay === null ? "" : isoOf(p.startDay));
  const [why, setWhy] = useState("");
  const startDay = startIso === "" ? null : dayOfDate(startIso, S.clock, today, S.day);
  const days = startDay === null ? Number.NaN : startDay - S.day;
  const named = title.trim() !== "" && title.trim() !== p.title;
  const moved = startDay !== null && startDay !== p.startDay;
  const startBad = (startIso !== "" && startDay === null) || (moved && (days < 1 || startDay > p.openedDay + START_MOVE_DAYS));
  // The proposal is made once, for a draft that has no page of its own yet.
  const [pages, setPages] = useState<SetupPage[]>(() => (there.length <= 3 && mayPages ? ready.filter((x) => PROPOSED.has(x.key)) : []));
  const [guests, setGuests] = useState<Guest[]>([]);
  const [touched, setTouched] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // A page being written: a new one, or (`key`) one of the list being renamed or given other tools (Paper "Set up · 2 page menu").
  const [naming, setNaming] = useState<{ title: string; kinds: ToolKind[]; key?: string } | null>(null);
  const [menu, setMenu] = useState<string | null>(null); // the page whose ⋯ menu is open
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const n = useRef(0);

  const close = () => { if (busy) return; if (touched && !leaving) setLeaving(true); else onClose(); };
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });
  useEffect(() => {
    const before = document.activeElement;
    panel.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); closeRef.current(); }
      if (e.key !== "Tab" || !panel.current) return;
      const all = [...panel.current.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), select:not(:disabled)")];
      const first = all[0], last = all.at(-1);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); if (before instanceof HTMLElement) before.focus(); };
  }, []);

  const change = (go: () => void) => { setTouched(true); setLeaving(false); setError(null); go(); };
  /** The key of a page of its own, new in this window. */
  const ownKey = () => "own" + n.current++;

  const save = async () => {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      if (named) {
        if (!send("project.renamed", { title: title.trim() }, () => act.project.rename(p.id, title.trim()))) return;
      }
      if (moved && startDay !== null) {
        if (!send("project.start.moved", { dueDay: startDay, why: why.trim() }, () => act.project.moveStart(p.id, startDay, why.trim()))) return;
        setWhy("");
      }
      // What went through leaves the list, so a retry after a refusal does not send it twice.
      for (const x of pages) {
        const out = await acts.create({ ...(x.pageId ? { pageId: x.pageId } : {}), title: x.title, icon: x.icon, tools: x.kinds.map((kind) => ({ kind })) });
        if (!out.ok) { setError(out.error); return; }
        setPages((l) => l.filter((y) => y.key !== x.key));
      }
      for (const g of guests) {
        if (!send("project.invited", { userId: g.userId, role: g.role }, () => act.project.invite(p.id, g.userId, g.role))) return;
        setGuests((l) => l.filter((y) => y.userId !== g.userId));
      }
      showToast(t("projectDraft.setupSaved"));
      onClose();
    } catch { setError(t("projectPages.notSaved")); }
    finally { setBusy(false); }
  };

  return {
    agent, there, ready, check, mayPages, mayInvite, mayName, mayStart, isoOf,
    title, setTitle, startIso, setStartIso, why, setWhy, startDay, days, named, moved, startBad,
    pages, setPages, guests, setGuests, leaving, setLeaving, naming, setNaming, menu, setMenu, find, setFind,
    busy, error, panel, close, change, ownKey, save,
  };
}
