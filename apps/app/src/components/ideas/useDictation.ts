"use client";
// Dictation for the raise composer, on the browser's own speech recognition (Web Speech API: Chrome, Edge,
// Safari). What it fixes over a bare recogniser: the language is the one chosen (the app's by default), not the
// browser's; Chrome ends a session after a pause, so it starts again until the person stops; final and
// interim words are kept apart, so earlier words never flicker; and every error says what went wrong.
import { useCallback, useEffect, useRef, useState } from "react";

type Alt = { transcript: string };
type Result = { isFinal: boolean; 0: Alt };
type SpeechEvent = { resultIndex: number; results: ArrayLike<Result> };
type ErrorEvent = { error: string };
type Recognition = {
  continuous: boolean; interimResults: boolean; lang: string;
  onresult: ((e: SpeechEvent) => void) | null; onend: (() => void) | null; onerror: ((e: ErrorEvent) => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};
type RecognitionCtor = new () => Recognition;

const speechCtor = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** Why dictation stopped on its own. */
export type DictationProblem = "unsupported" | "blocked" | "no-mic" | "network" | "failed";

// The recogniser's error codes, as the problem the person can act on. "no-speech" and "aborted" are not problems:
// a pause, or our own stop.
export function problemOf(code: string): DictationProblem | null {
  if (code === "no-speech" || code === "aborted") return null;
  if (code === "not-allowed" || code === "service-not-allowed") return "blocked";
  if (code === "audio-capture") return "no-mic";
  if (code === "network") return "network";
  return "failed";
}

/** The text with what was heard added after it, on one space. */
export const joinHeard = (base: string, heard: string): string => {
  const b = base.replace(/\s+$/, ""), h = heard.trim();
  return !h ? b : b ? b + " " + h : h;
};

export function useDictation({ value, onChange, lang, onProblem }: {
  value: string;
  onChange: (v: string) => void;
  lang: string; // BCP 47, e.g. "de-DE"
  onProblem: (p: DictationProblem) => void;
}) {
  const [on, setOn] = useState(false);
  const [heard, setHeard] = useState({ final: "", interim: "" });
  const [since, setSince] = useState(0);
  const rec = useRef<Recognition | null>(null);
  const want = useRef(false); // the person has not stopped yet: a session that ends is started again
  const base = useRef(""); // the text before dictation, kept for Discard
  const finals = useRef("");
  const live = useRef({ value, onChange, onProblem });
  useEffect(() => { live.current = { value, onChange, onProblem }; });

  const close = useCallback(() => {
    want.current = false;
    const r = rec.current;
    rec.current = null;
    if (r) { r.onresult = null; r.onend = null; r.onerror = null; r.abort(); }
    setOn(false);
  }, []);

  const begin = useCallback((language: string) => {
    const Ctor = speechCtor();
    if (!Ctor) { live.current.onProblem("unsupported"); return false; }
    const r = new Ctor();
    r.continuous = true; r.interimResults = true; r.lang = language;
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const said = e.results[i][0].transcript;
        if (e.results[i].isFinal) finals.current = joinHeard(finals.current, said);
        else interim += said;
      }
      setHeard({ final: finals.current, interim: interim.trim() });
      live.current.onChange(joinHeard(base.current, joinHeard(finals.current, interim)));
    };
    r.onerror = (e) => {
      const p = problemOf(e.error);
      if (p) { close(); live.current.onProblem(p); }
    };
    r.onend = () => {
      if (rec.current !== r) return;
      if (want.current) { try { r.start(); return; } catch { /* falls through: the session is over */ } }
      close();
    };
    rec.current = r;
    try { r.start(); } catch { close(); live.current.onProblem("failed"); return false; }
    return true;
  }, [close]);

  const start = useCallback(() => {
    if (rec.current) return;
    base.current = live.current.value;
    finals.current = "";
    setHeard({ final: "", interim: "" });
    want.current = true;
    if (begin(lang)) { setOn(true); setSince(Date.now()); }
  }, [begin, lang]);

  /** Keep what was heard: the interim words become final as they are. */
  const stop = useCallback(() => {
    const text = joinHeard(base.current, joinHeard(finals.current, heard.interim));
    close();
    live.current.onChange(text);
  }, [close, heard.interim]);

  /** Throw away what was heard: the text is as it was before. */
  const discard = useCallback(() => { close(); live.current.onChange(base.current); }, [close]);

  /** Another language while listening: the words so far stay, the rest is heard in the new one. */
  const relang = useCallback((language: string) => {
    if (!rec.current) return;
    const r = rec.current;
    r.onresult = null; r.onend = null; r.onerror = null; r.abort();
    rec.current = null;
    base.current = joinHeard(base.current, finals.current);
    finals.current = "";
    setHeard({ final: "", interim: "" });
    if (!begin(language)) setOn(false);
  }, [begin]);

  useEffect(() => () => { want.current = false; rec.current?.abort(); }, []);

  return { on, heard, since, start, stop, discard, relang, supported: () => !!speechCtor() };
}
