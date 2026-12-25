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
import type { RaiseDerived } from "./useRaisePage";
import type { RaiseState } from "./useRaiseState";

/** The follow-up starts with the old title as its line and the editable context about the answer, while both are empty. */
function useFollowUpStart({ follows, stage, startText, setStartText, segs, setSegs, t }: RaiseState) {
  const followed = useRef<string | null>(null); // the follow-up whose start was filled in: once, so a person's own edits are never overwritten
  useEffect(() => {
    if (!follows || followed.current === follows.id || stage !== "start") return;
    followed.current = follows.id;
    if (startText.trim() || segsContext(segs).trim()) return;
    const start = followDraft(follows, t);
    setStartText(start.text);
    setSegs(splitSegs(start.context));
  }, [follows, stage, startText, segs, t, setStartText, setSegs]);
}

/** The dev panel's "Fill a sample idea", offered while the start view is open (shell/devFill.ts). */
function useSampleFill(st: RaiseState) {
  const { stage, seed, preview, setStartText, setSegs, caretRef, setStartAff, setMenu, setFiles, slot, fillRef } = st;
  useEffect(() => (stage === "start" ? registerDevFill(() => fillRef.current()) : undefined), [stage, fillRef]);
  // `fixed`: the demo controls' fill - the same sample every time.
  useEffect(() => {
    fillRef.current = (fixed = false) => {
      const x = DEV_SAMPLES[fixed ? 0 : Math.floor(Math.random() * DEV_SAMPLES.length)];
      // People from this company's own seed: the samples' names only where they exist (the static demo renames them).
      const known = (n: string) => seed.people.some((p) => p.name === n);
      setStartText(x.text);
      setSegs(splitSegs(x.ctx));
      caretRef.current = null;
      setStartAff(x.aff.filter((a) => !/^[A-Z]\. /.test(a) || known(a)));
      setMenu(null);
      setFiles((f) => ({ ...f, [slot]: x.files.map((name) => ({ id: newId("f"), name, url: "", img: false, file: new File([], name) })) }));
      preview.setExtras(slot, { vis: "public", visTo: [] });
    };
  });
}

type ScriptClicks = { idea: boolean; send: boolean; answer: string | null; preview: boolean; close: boolean; confirm: boolean };
const NO_CLICK: ScriptClicks = { idea: false, send: false, answer: null, preview: false, close: false, confirm: false };

/** The clicks of the script the page can take right now. `answer`: the script's next answer, when it is not in the composer yet. */
function scriptClicks(st: RaiseState, d: RaiseDerived): ScriptClicks {
  const { ready, story, draft, sending, stage, view, looking, startText, segs, text, busy, pubStep, prepping } = st;
  const { published, evaluating, scriptAt, canFinalize } = d;
  if (!story || !ready || sending || published || pubStep || busy) return NO_CLICK;
  const chatting = !!draft && stage === "chat";
  const typed = stage === "start" ? startText.trim() || segsContext(segs).trim() : draft && view === "chat" ? text.trim() : "";
  const next = scriptAt >= 1 && scriptAt <= FILLED_ANSWERS ? DEMO_SCRIPT[scriptAt].say : null;
  return {
    idea: stage === "start" && !evaluating,
    send: !evaluating && typed.length >= 3,
    answer: chatting && view === "chat" && next && text.trim() !== next ? next : null,
    preview: chatting && canFinalize && !looking && !prepping,
    close: chatting && (looking || prepping),
    confirm: looking && !!draft,
  };
}

/**
 * The demo controls (lib/demo-controls.ts): the click the script needs next, made from the controls - fill, Ask NextUp, each answer filled
 * and sent, the last look, Choose a desk. The handlers are this render's (see Sync in Raise.tsx).
 */
function useScriptClicks(st: RaiseState, d: RaiseDerived) {
  const { setText, fillRef, chatField, setPrepping, nav, looking } = st;
  const { scriptAt } = d;
  const scriptRef = useRef({ send: () => {}, preview: () => {}, findReceiver: () => {} });
  const { idea, send, answer, preview, close, confirm } = scriptClicks(st, d);
  useEffect(() => (idea || send || answer || preview || close || confirm ? registerRaiseHooks({
    at: scriptAt,
    fillIdea: idea ? () => fillRef.current(true) : null,
    fillAnswer: answer ? () => { setText(answer); setTimeout(() => chatField.current?.focus(), 0); } : null,
    send: send ? () => scriptRef.current.send() : null,
    preview: preview ? () => scriptRef.current.preview() : null,
    closePreview: close ? () => { setPrepping(false); if (looking) nav({ view: "chat" }); } : null,
    findReceiver: confirm ? () => scriptRef.current.findReceiver() : null,
  }) : undefined), [idea, send, answer, preview, close, confirm, scriptAt, setText, fillRef, chatField, setPrepping, nav, looking]);
  return scriptRef;
}

/** Sent from the controls: the desk NextUp proposes first gets it, no dialog to answer. Once the desks are in, after a moment to read them. */
function useAutoPick(pubStep: RaiseState["pubStep"]) {
  const autoPick = useRef(false);
  const publishRef = useRef<(to: Desk) => Promise<void>>(async () => {});
  useEffect(() => {
    if (!autoPick.current || !pubStep || !("desks" in pubStep) || !pubStep.desks.length) return;
    autoPick.current = false;
    const to = pubStep.desks[0], t = setTimeout(() => void publishRef.current(to), 1200);
    return () => clearTimeout(t);
  }, [pubStep]);
  return { autoPick, publishRef };
}

export function useRaiseDemo(st: RaiseState, d: RaiseDerived) {
  useFollowUpStart(st);
  useSampleFill(st);
  const scriptRef = useScriptClicks(st, d);
  return { scriptRef, ...useAutoPick(st.pubStep) };
}
