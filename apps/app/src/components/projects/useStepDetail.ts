"use client";
// An opened step's state and moves: the text and details being written, the reason a block needs, the due date in
// days, the ask to the sponsor, the ticket link, and its history. Escape closes the sheet; it takes the focus on open.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAct, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { useCaseNames } from "@/components/workspace/useCaseNames";
import { newId } from "@/features/cases/events";
import { helpView } from "@/features/projects/measure-view";
import { appendEventAction } from "@/server/actions/events";
import type { ReducedProject, Step, StepColumn } from "@/features/projects/types";
import { safeUrl, timelineOf, toolOf } from "@/features/projects/views";
import { useLocale } from "@/i18n/client";
import { idViewerOf } from "@/components/workspace/viewer";
import { teamOf, useRights, useSend, withIds } from "./parts";

export type StepDetailState = ReturnType<typeof useStepDetail>;

export function useStepDetail(p: ReducedProject, s: Step, onClose: () => void) {
  const viewer = useViewer();
  const { actorUserId } = viewer;
  const { S, seed, serverMode, tenant } = useWorkspace();
  const act = useAct();
  const { showToast } = useShell();
  const router = useRouter();
  const names = useCaseNames();
  const locale = useLocale();
  const r = useRights(p);
  const send = useSend(p);
  const team = withIds(teamOf(p, seed.seats));
  const edit = r.editStep(s);
  const [text, setText] = useState(s.text);
  const [note, setNote] = useState(s.note);
  const [why, setWhy] = useState<string | null>(null);
  const [inDays, setInDays] = useState("");
  const [removing, setRemoving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [askText, setAskText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkKey, setLinkKey] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const meOnTeam = team.find((m) => m.userId === actorUserId);
  const dirty = text.trim() !== s.text || note.trim() !== s.note;
  const change = (c: Parameters<typeof act.project.editStep>[2]) => send("project.step.edited", { stepId: s.id, ...c }, () => act.project.editStep(p.id, s.id, c));
  const move = (to: StepColumn, w?: string) => send("project.step.moved", { stepId: s.id, to, why: w }, () => act.project.moveStep(p.id, s.id, to, w));
  const save = () => {
    const c: { text?: string; note?: string } = {};
    if (text.trim() && text.trim() !== s.text) c.text = text.trim();
    if (note.trim() !== s.note) c.note = note.trim();
    if (Object.keys(c).length) change(c);
  };
  const late = s.dueDay !== null && s.column !== "done" && S.day > s.dueDay;
  const tool = s.external ? toolOf(s.external.system) : null;
  const href = safeUrl(s.external?.url);
  const badUrl = linkUrl.trim() !== "" && !safeUrl(linkUrl);
  // Ask the sponsor: the team asks for help on a step that is still open; every ask of this step and whether it was answered.
  const help = helpView(p, s, S, idViewerOf(viewer), names.roleTitle);
  const askSponsor = () => {
    const body = askText.trim();
    if (!body) return;
    const payload = { stepId: s.id, text: body };
    const went = send("project.help.asked", payload, () => {
      if (!serverMode) { act.project.askHelp(p.id, s.id, body); return; }
      void appendEventAction({ slug: tenant.slug, id: newId("e"), type: "project.help.asked", target: p.id, payload }).then((res) => {
        if (res.ok) router.refresh(); else showToast(res.error);
      });
    });
    if (went) { setAskText(""); setAsking(false); }
  };
  // Everything that happened to this card, oldest first.
  const ids = new Set(p.history.filter((e) => e.payload?.stepId === s.id).map((e) => e.id));
  const story = timelineOf(p, locale).filter((l) => ids.has(l.id));
  const cycle = s.startedDay !== null && s.doneDay !== null ? s.doneDay - s.startedDay : null;

  return {
    r, send, team, edit, text, setText, note, setNote, why, setWhy, inDays, setInDays, removing, setRemoving, asking, setAsking, askText, setAskText,
    linkUrl, setLinkUrl, linkKey, setLinkKey, panel, meOnTeam, dirty, change, move, save, late, tool, href, badUrl, help, askSponsor, story, cycle,
  };
}
