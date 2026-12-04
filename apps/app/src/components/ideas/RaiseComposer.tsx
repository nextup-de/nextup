"use client";
// The gold-ringed composer, on the start page and under the chat (Paper "Concept · Raise composer", proposal A,
// chosen 5 Dec 2026): the field on top, then the attached files, the start page's questions (RaisePrompts.tsx),
// and a toolbar along the bottom - the add-ons on the left (RaiseActions), dictation and send on the right.
// Enter sends, Shift+Enter is a new line. While dictating the card becomes the voice mode: what was heard,
// a level, Discard, Done and the time (useDictation.ts).
// On a demo-stage company `fill` puts the demo script's next text in the field (features/ideas/demo-script).
import { useEffect, useRef, useState } from "react";
import { useLocale, useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { Icon, Mic, Solid } from "./raiseIcons";
import { PersonButton } from "./RaisePerson";
import { useDictation, type DictationProblem } from "./useDictation";
import s from "./Raise.module.css";

export type Chip = { key: string; title: string; sub: string; kind: "person" | "meeting" | "file" | "affected" | "private" | "custom"; person?: string; lead: string; img?: string; icon?: "meeting" | "affected" | "lock"; open: () => void; remove: () => void };

// The languages dictation offers; the app's own comes first.
const LANGS = [["de-DE", "Deutsch"], ["en-US", "English"]] as const;
const PROBLEM: Record<DictationProblem, MessageKey> = {
  unsupported: "ideas.pageToastNoDictation", blocked: "ideas.voiceBlocked", "no-mic": "ideas.voiceNoMic", network: "ideas.voiceNetwork", failed: "ideas.voiceFailed",
};
const BARS = 28;

export function RaiseComposer({ value, onChange, onSubmit, placeholder, canSend, sendLabel, fieldRef, chips, onProblem, fill, body, ask, actions }: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  placeholder: string;
  canSend: boolean;
  sendLabel: string;
  fieldRef?: React.RefObject<HTMLTextAreaElement | null>;
  chips: Chip[]; // attached files and the like, between the text and the toolbar
  onProblem: (text: string) => void; // a toast: why dictation stopped
  fill?: { label: string; text: string } | null;
  body?: React.ReactNode; // under the field, scrolling with it: the start page's text and blocks (RaisePrompts.tsx)
  ask?: React.ReactNode; // the start page's questions, once something is written (PromptAsk)
  actions?: React.ReactNode; // the add-ons along the bottom edge (RaiseActions)
}) {
  const t = useT(), locale = useLocale();
  const [lang, setLang] = useState<string>(locale === "de" ? "de-DE" : "en-US");
  const voice = useDictation({ value, onChange, lang, onProblem: (p) => onProblem(t(PROBLEM[p])) });
  const [now, setNow] = useState(0);
  const stripRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (!voice.on) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [voice.on]);

  // Back in the field after dictating, with the caret at the end.
  const wasOn = useRef(false);
  useEffect(() => {
    if (wasOn.current && !voice.on) { const el = fieldRef?.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
    wasOn.current = voice.on;
  }, [voice.on, fieldRef]);

  // The right edge fades while chips run past it.
  const measure = () => { const el = stripRef.current; if (el) setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 4); };
  useEffect(measure, [chips.length]);

  const secs = voice.on ? Math.max(0, Math.floor((now - voice.since) / 1000)) : 0;
  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

  return (
    <div className={s.composer}>
      <div className={s.aura} />
      <div className={s.ring}>
        <div className={s.inner}>
          {voice.on ? (
            <div className={s.voice} role="group" aria-label={t("ideas.voiceListening")}
              onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); voice.discard(); } }}>
              <p className={s.voiceText} aria-live="polite">
                {voice.heard.final || voice.heard.interim
                  ? <>{voice.heard.final}{voice.heard.final && voice.heard.interim ? " " : ""}<span className={s.voiceInterim}>{voice.heard.interim}</span></>
                  : <span className={s.voiceInterim}>{t("ideas.voiceSpeakNow")}</span>}
              </p>
              <div className={s.voiceLevel} aria-hidden="true">
                {Array.from({ length: BARS }, (_, i) => <span key={i} className={s.voiceBar} />)}
              </div>
              <div className={s.voiceRow}>
                <button type="button" className={s.voiceQuiet} onClick={voice.discard}>{t("ideas.voiceDiscard")}</button>
                <button type="button" className={s.voiceStop} onClick={voice.stop} autoFocus title={t("ideas.composerStopDictation")} aria-label={t("ideas.composerStopDictation")}><span className={s.voiceStopMark} /></button>
                <span className={s.voiceClock}>{clock}</span>
              </div>
              <label className={s.voiceLang}>
                <select aria-label={t("ideas.voiceLanguage")} value={lang} onChange={(e) => { setLang(e.target.value); voice.relang(e.target.value); }}>
                  {LANGS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                </select>
                <Icon name="down" size={10} width={2.6} />
              </label>
            </div>
          ) : (
            <>
              {/* The field and the body scroll as one. */}
              <div className={s.fieldScroll} data-body={!!body || undefined}>
                <textarea ref={fieldRef} className={s.field} rows={1} value={value} placeholder={placeholder} aria-label={placeholder}
                  onChange={(e) => onChange(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSubmit(); } }} />
                {body}
              </div>
              {chips.length > 0 && (
                <div ref={stripRef} className={s.strip} data-more={more} onScroll={measure}
                  onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
                  {chips.map((c) => (
                    <span key={c.key} className={s.chip}>
                      {c.person && <PersonButton name={c.person} className={`${s.lead} ${s.leadBig}`}>{c.lead}</PersonButton>}
                      <button type="button" className={s.chipOpen} onClick={c.open} title={t("ideas.composerViewEdit")}>
                        {!c.person && <span className={`${s.lead} ${s.leadBig}`} data-kind={c.kind} style={c.img ? { backgroundImage: `url(${c.img})` } : undefined}>
                          {c.icon ? <Icon name={c.icon} size={12} /> : !c.img && c.lead}
                        </span>}
                        <span className={s.chipText}><span className={s.chipTitle}>{c.title}</span><span className={s.chipSub}>{c.sub}</span></span>
                      </button>
                      <button type="button" className={s.chipX} onClick={c.remove} title={t("ideas.cardRemove")} aria-label={t("ideas.cardRemoveWhat", { what: c.title })}><Icon name="x" size={7.5} width={3} /></button>
                    </span>
                  ))}
                </div>
              )}
              {ask}
              <div className={s.toolbar}>
                {actions ?? <span />}
                <span className={s.toolEnd}>
                  {fill && (
                    <button type="button" className={s.fill} title={t("ideas.composerInsert", { text: fill.text })} aria-label={t("ideas.composerInsertThe", { label: fill.label.toLowerCase() })}
                      onClick={() => { onChange(fill.text); setTimeout(() => { const el = fieldRef?.current; if (el) { el.focus(); el.selectionStart = el.selectionEnd = el.value.length; } }, 0); }}>
                      <Solid name="sparkle" size={9} fill="currentColor" /><span className={s.fillLabel}>{fill.label}</span>
                    </button>
                  )}
                  <button type="button" className={s.dictate} onClick={voice.start} title={t("ideas.composerDictate")} aria-label={t("ideas.composerDictate")}><Mic size={18} /></button>
                  <button type="button" className={s.send} data-ready={canSend} onClick={onSubmit} disabled={!canSend} title={sendLabel} aria-label={sendLabel}><Icon name="up" size={14} stroke="var(--nh-on-brand)" width={2.6} /></button>
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
