"use client";
// What fills the raise page (Raise.tsx) from outside: the follow-up's start, the dev panel's sample idea
// (shell/devFill.ts) and the demo controls (lib/demo-controls.ts), which make the click the script needs next.
import { useEffect, useRef } from "react";
import { newId } from "@/features/cases/events";
import { followDraft } from "@/features/cases/links";
import { segsContext, splitSegs } from "@/features/ideas/prompts";
import { DEMO_SCRIPT, FILLED_ANSWERS } from "@/features/ideas/demo-script";
import type { Desk } from "@/features/ideas/desks";
import { registerRaiseHooks } from "@/lib/demo-controls";
import { DEV_SAMPLES, registerDevFill } from "@/components/shell/devFill";
import type { RaiseState } from "./useRaiseState";
import type { RaiseDerived } from "./useRaisePage";

export function useRaiseDemo(st: RaiseState, d: RaiseDerived) {
  const { t, seed, ready, story, preview, draft, sending, follows, stage, view, looking, startText, setStartText, segs, setSegs,
    caretRef, setStartAff, setMenu, setFiles, slot, fillRef, text, setText, chatField, busy, pubStep, prepping } = st;
  const { published, evaluating, scriptAt, canFinalize } = d;

  const followed = useRef<string | null>(null); // the follow-up whose start was filled in: once, so a person's own edits are never overwritten
  // The follow-up starts with the old title as its line and the editable context about the answer, while both are empty.
  useEffect(() => {
    if (!follows || followed.current === follows.id || stage !== "start") return;
    followed.current = follows.id;
    if (startText.trim() || segsContext(segs).trim()) return;
    const start = followDraft(follows, t);
    setStartText(start.text);
    setSegs(splitSegs(start.context));
  }, [follows, stage, startText, segs, t, setStartText, setSegs]);

  // The dev panel's "Fill a sample idea", offered while the start view is open (shell/devFill.ts).
  useEffect(() => (stage === "start" ? registerDevFill(() => fillRef.current()) : undefined), [stage, fillRef]);
  // `fixed`: the demo controls' fill - the same sample every time.
  useEffect(() => {
    fillRef.current = (fixed = false) => {
      const x = DEV_SAMPLES[fixed ? 0 : Math.floor(Math.random() * DEV_SAMPLES.length)];
      // People from this company's own seed: the samples' names only where they exist (the static demo renames them).
      const known = (n: string) => seed.people.some((p) => p.name === n);
      setStartText(x.text); setSegs(splitSegs(x.ctx)); caretRef.current = null; setStartAff(x.aff.filter((a) => !/^[A-Z]\. /.test(a) || known(a))); setMenu(null);
      setFiles((f) => ({ ...f, [slot]: x.files.map((name) => ({ id: newId("f"), name, url: "", img: false, file: new File([], name) })) }));
      preview.setExtras(slot, { vis: "public", visTo: [] });
    };
  });

  // The demo controls (lib/demo-controls.ts): the click the script needs next, made from the controls -
  // fill, Ask NextUp, each answer filled and sent, the last look, Choose a desk. The handlers are this render's (see Sync in Raise.tsx).
  const scriptRef = useRef({ send: () => {}, preview: () => {}, findReceiver: () => {} });
  const autoPick = useRef(false); // sent from the controls: the desk NextUp proposes first gets it, no dialog to answer
  const publishRef = useRef<(to: Desk) => Promise<void>>(async () => {});
  const idle = ready && !sending && !published && !pubStep && !busy;
  const canIdea = story && idle && stage === "start" && !evaluating;
  const canSend = story && idle && !evaluating && (stage === "start" ? (startText.trim() || segsContext(segs).trim()).length >= 3 : !!draft && view === "chat" && text.trim().length >= 3);
  const answer = story && scriptAt >= 1 && scriptAt <= FILLED_ANSWERS ? DEMO_SCRIPT[scriptAt].say : null; // the script's next answer
  const canAnswer = story && idle && stage === "chat" && view === "chat" && !!draft && !!answer && text.trim() !== answer;
  const canPreview = story && idle && stage === "chat" && !!draft && canFinalize && !looking && !prepping;
  const canConfirm = story && idle && looking && !!draft;
  useEffect(() => (canIdea || canSend || canAnswer || canPreview || canConfirm ? registerRaiseHooks({
    at: scriptAt,
    fillIdea: canIdea ? () => fillRef.current(true) : null,
    fillAnswer: canAnswer && answer ? () => { setText(answer); setTimeout(() => chatField.current?.focus(), 0); } : null,
    send: canSend ? () => scriptRef.current.send() : null,
    preview: canPreview ? () => scriptRef.current.preview() : null,
    findReceiver: canConfirm ? () => scriptRef.current.findReceiver() : null,
  }) : undefined), [canIdea, canSend, canAnswer, answer, canPreview, canConfirm, scriptAt, setText, fillRef, chatField]);
  // Sent from the controls: once the desks are in, the first one receives it after a moment to read it.
  useEffect(() => {
    if (!autoPick.current || !pubStep || !("desks" in pubStep) || !pubStep.desks.length) return;
    autoPick.current = false;
    const to = pubStep.desks[0], t = setTimeout(() => void publishRef.current(to), 1200);
    return () => clearTimeout(t);
  }, [pubStep]);

  return { scriptRef, autoPick, publishRef };
}
