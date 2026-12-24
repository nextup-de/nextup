"use client";
// The raise page (Raise.tsx) in step with the URL, the clock and the studio: open the idea the URL names, put
// back a message a reload cut off, name a new idea in the URL, and leave a screen the idea cannot show.
import { useCallback, useEffect, useRef } from "react";
import { newId } from "@/features/cases/events";
import { EMPTY_BODY, splitSegs } from "@/features/ideas/prompts";
import { splitUpdate } from "@/features/ideas/raise";
import type { RaiseState } from "./useRaiseState";
import type { RaiseDerived } from "./useRaisePage";

export function useRaiseSync(st: RaiseState, d: RaiseDerived) {
  const { t, ready, studio, showToast, draft, sending, urlIdea, setMissing, shownIdea, stage, view, nav, openId, setOpenId, setStage,
    setText, setAsk, setMenu, setStartText, setSegs, setAskHidden, caretRef, setStartAff, setEvalOn, setSlot, aliases, busy, pubStep, setNow,
    prepping, setPrepping } = st;
  const { published, railDone } = d;

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, [setNow]);

  // The start page, empty: a new idea, or where the browser's back led from an open one.
  const toStart = useCallback(() => {
    studio.startNew(); setText(""); setAsk(null); setMenu(null); setOpenId(null);
    setStage("start"); setStartText(""); setSegs(EMPTY_BODY);
    setAskHidden(false); caretRef.current = null; setStartAff([]); setEvalOn(false); setSlot(newId("n"));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- studio.startNew is stable
  }, [studio.startNew, setText, setOpenId, setStage, setStartText, setSegs, setStartAff, setSlot]);

  // The URL changed (a link, the back button, a reload): open the idea it names, or go to the start page.
  // Arriving with no idea in the URL, the conversation open on the last visit is put back in it. Only once
  // the person is known (`ready`), so nobody else's draft is opened on the way.
  const seenIdea = useRef<string | null | undefined>(undefined); // the URL's idea last handled; undefined before the first
  useEffect(() => {
    if (!ready) return;
    const before = seenIdea.current;
    if (before === urlIdea) return;
    seenIdea.current = urlIdea;
    setPrepping(false); // the last look being laid out was the other idea's
    if (urlIdea) {
      if (studio.draft?.id === urlIdea) return;
      void studio.open(urlIdea).then((d) => {
        if (!d) { studio.setError(""); toStart(); setMissing(urlIdea); return; } // not this person's, or gone: never rewrite the history
        if (before !== undefined) setText(""); // arriving, the box is empty or holds a message a reload cut off
        setAsk(null); setMenu(null); setEvalOn(false);
        setStage("chat"); setOpenId(urlIdea); setSlot(aliases[urlIdea] ?? urlIdea);
      });
    } else if (before === undefined) {
      if (openId && stage === "chat") nav({ idea: openId }, "replace");
    } else toStart();
  }, [ready, urlIdea]); // eslint-disable-line react-hooks/exhaustive-deps -- on a change of the URL's idea only

  // A second of placeholder, then the last look. Left within that second - another page, or a step back in the demo - it never opens.
  useEffect(() => {
    if (!prepping) return;
    const open = setTimeout(() => { setPrepping(false); nav({ view: "preview" }); }, 1000);
    return () => clearTimeout(open);
  }, [prepping, setPrepping, nav]);

  // A reload cut off a message before it was answered: it is back in the box, the idea itself on the start page.
  useEffect(() => {
    const r = studio.recovered;
    if (!r) return;
    studio.setRecovered(null);
    if (r.first) {
      const at = r.text.indexOf("\n\n");
      setStartText(at < 0 ? r.text : r.text.slice(0, at));
      setSegs(at < 0 ? EMPTY_BODY : splitSegs(r.text.slice(at + 2)));
    } else setText(splitUpdate(r.text).said);
    showToast(t("ideas.pageToastRecovered"));
  }, [studio.recovered]); // eslint-disable-line react-hooks/exhaustive-deps -- when one comes back

  // A new idea got its id (NextUp's first reply): the URL names it from now on, without a new history entry.
  // The reply can come while the evaluation still plays on the start page, so it waits for the chat too.
  const seenDraft = useRef<string | null>(null);
  useEffect(() => {
    const id = draft?.id ?? null;
    if (!id || stage !== "chat" || id === seenDraft.current) return;
    seenDraft.current = id;
    setOpenId(id);
    if (!shownIdea) { seenIdea.current = id; nav({ idea: id }, "replace"); }
  }, [draft?.id, stage]); // eslint-disable-line react-hooks/exhaustive-deps -- on a new draft in the chat only

  // A screen the idea cannot show (the last look or the export of a published idea, or before the rail is done):
  // the chat instead. Checked once the idea in the URL is the one loaded, and not while it is being worked on.
  useEffect(() => {
    if (!draft || draft.id !== urlIdea || sending || busy || pubStep || view === "chat") return;
    const ok = view === "preview" || view === "export" ? !published && railDone : true;
    if (!ok) nav({ view: "chat" }, "replace");
  }, [draft, urlIdea, sending, busy, pubStep, view, published, railDone, nav]);

  return toStart;
}
