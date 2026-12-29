"use client";
// What works the raise page (Raise.tsx) from outside: the dev panel's sample idea
// (devFill.ts) and the demo controls (components/demo/storyState.ts), which make the click the script needs next.
import { useEffect, useRef, type RefObject } from "react";
import { newId } from "@/features/cases/events";
import { segsContext, splitSegs } from "@/features/ideas/prompts";
import { DEMO_SCRIPT, FILLED_ANSWERS } from "@/features/demo/idea-script";
import { registerRaiseHooks } from "./storyState";
import { DEV_SAMPLES, registerDevFill } from "./devFill";
import type { RaiseToolsProps } from "@/components/ideas/raiseTools";
import type { RaiseCtx } from "@/components/ideas/useRaisePage";

/** The dev panel's "Fill a sample idea", offered while the start view is open (devFill.ts). */
function useSampleFill(st: RaiseCtx) {
  const { stage, seed, preview, setStartText, setSegs, caretRef, setStartAff, setMenu, setFiles, slot } = st;
  const fillRef = useRef<(fixed?: boolean) => void>(() => {});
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
  return fillRef;
}

type ScriptClicks = { idea: boolean; send: boolean; answer: string | null; preview: boolean; close: boolean; confirm: boolean };
const NO_CLICK: ScriptClicks = { idea: false, send: false, answer: null, preview: false, close: false, confirm: false };

/** What the author has written and not sent yet, in the start form or in the composer. */
function typedIn({ stage, view, draft, startText, segs, text }: RaiseCtx): string {
  if (stage === "start") return startText.trim() || segsContext(segs).trim();
  return draft && view === "chat" ? text.trim() : "";
}

/** The script's next answer, when it is not in the composer yet. */
function nextAnswer({ view, scriptAt, text }: RaiseCtx): string | null {
  if (view !== "chat" || scriptAt < 1 || scriptAt > FILLED_ANSWERS) return null;
  const next = DEMO_SCRIPT[scriptAt].say;
  return text.trim() === next ? null : next;
}

/** The clicks of the script the page can take right now. */
function scriptClicks(r: RaiseCtx): ScriptClicks {
  const { ready, story, draft, sending, stage, looking, busy, pubStep, prepping, published, evaluating, canFinalize } = r;
  if (!story || !ready || sending || published || pubStep || busy) return NO_CLICK;
  const chatting = !!draft && stage === "chat", open = looking || prepping;
  return {
    idea: stage === "start" && !evaluating,
    send: !evaluating && typedIn(r).length >= 3,
    answer: chatting ? nextAnswer(r) : null,
    preview: chatting && canFinalize && !open,
    close: chatting && open,
    confirm: looking && !!draft,
  };
}

/**
 * The demo controls (components/demo/storyState.ts): the click the script needs next, made from the controls - fill, Ask NextUp,
 * each answer filled and sent, the last look, Choose a desk.
 */
function useScriptClicks(
  r: RaiseCtx, clicks: RefObject<Pick<RaiseToolsProps, "send" | "preview" | "confirm">>, fillRef: RefObject<(fixed?: boolean) => void>,
  autoPick: RefObject<boolean>,
) {
  const { setText, chatField, setPrepping, nav, looking, scriptAt } = r;
  const { idea, send, answer, preview, close, confirm } = scriptClicks(r);
  useEffect(() => (idea || send || answer || preview || close || confirm ? registerRaiseHooks({
    at: scriptAt,
    fillIdea: idea ? () => fillRef.current(true) : null,
    fillAnswer: answer ? () => { setText(answer); setTimeout(() => chatField.current?.focus(), 0); } : null,
    send: send ? () => clicks.current.send() : null,
    preview: preview ? () => clicks.current.preview() : null,
    closePreview: close ? () => { setPrepping(false); if (looking) nav({ view: "chat" }); } : null,
    findReceiver: confirm ? () => { autoPick.current = true; clicks.current.confirm(); } : null,
  }) : undefined), [idea, send, answer, preview, close, confirm, scriptAt, setText, fillRef, chatField, setPrepping, nav, looking, clicks, autoPick]);
}

/** Sent from the controls: the desk NextUp proposes first gets it, no dialog to answer. Once the desks are in, after a moment to read them. */
function useAutoPick(pubStep: RaiseCtx["pubStep"], publish: RefObject<RaiseToolsProps["publish"]>) {
  const autoPick = useRef(false);
  useEffect(() => {
    if (!autoPick.current || !pubStep || !("desks" in pubStep) || !pubStep.desks.length) return;
    autoPick.current = false;
    const to = pubStep.desks[0], t = setTimeout(() => void publish.current(to), 1200);
    return () => clearTimeout(t);
  }, [pubStep, publish]);
  return autoPick;
}

/** The latest value for a handler that runs later: a registered click calls the page's handlers of the last render. */
function useLatest<V>(value: V): RefObject<V> {
  const ref = useRef(value);
  useEffect(() => { ref.current = value; });
  return ref;
}

export function RaiseTools({ r, publish, ...clicks }: RaiseToolsProps) {
  const fillRef = useSampleFill(r);
  const autoPick = useAutoPick(r.pubStep, useLatest(publish));
  useScriptClicks(r, useLatest(clicks), fillRef, autoPick);
  return null;
}
