"use client";
// The idea's context: one folded line until opened; while edited, its text, the author's labelled lines and
// the presets to add one (or a line with a label of one's own).
import { useT } from "@/i18n/client";
import { Fold } from "@/components/ui/elements";
import { dbl, focusEnd, own } from "./ideaEditing";
import { Plus, X } from "./ideaIcons";
import { Head, Lines, OwnButtons } from "./IdeaPartBits";
import { PRESETS, type DraftLine, type IdeaEditor } from "./useIdeaEditor";
import s from "./IdeaPage.module.css";

export function IdeaContextSection({ ed }: { ed: IdeaEditor }) {
  const t = useT();
  const c = ed.content, d = ed.draft;
  const hint = t("team.ideaDoubleClick");
  const setLine = (i: number, patch: Partial<DraftLine>) => ed.setDraft({ ...d, lines: d.lines.map((l, k) => (k === i ? { ...l, ...patch } : l)) });
  const used = d.lines.map((l) => l.label);
  return (
    <section className={s.sec} data-tone="context" data-open={own(ed, "context")} {...dbl(ed, "context", hint)}>
      {ed.editing("context") && <Head label={t("team.ideaContext")}><OwnButtons ed={ed} part="context" /></Head>}
      {ed.editing("context") ? (
        <>
          <textarea className={s.ctxField} rows={2} value={d.context} aria-label={t("team.ideaContext")} placeholder={t("ideas.cardContextPlaceholder")}
            ref={ed.all ? undefined : focusEnd} onChange={(e) => ed.setDraft({ ...d, context: e.target.value })} />
          {d.lines.length > 0 && (
            <div className={s.lines}>
              {(d.lines as DraftLine[]).map((l, i) => (
                <div key={i} className={s.line}>
                  {l.custom
                    ? <input className={s.lineLabelEdit} value={l.label} placeholder={t("ideas.cardLabel")} aria-label={t("ideas.cardLabel")} autoFocus={!l.label} onChange={(e) => setLine(i, { label: e.target.value })} />
                    : <span className={s.lineLabel}>{l.label}</span>}
                  <textarea className={s.lineText} rows={1} value={l.text} placeholder={t("ideas.cardAddLine")} aria-label={l.label || t("ideas.cardLine")} autoFocus={!l.text && !l.custom && i === d.lines.length - 1}
                    onChange={(e) => setLine(i, { text: e.target.value })} />
                  <X what={l.label || t("ideas.cardThisLine")} onClick={() => ed.setDraft({ ...d, lines: d.lines.filter((_, k) => k !== i) })} />
                </div>
              ))}
            </div>
          )}
          <div className={s.chips}>
            {PRESETS.map((k) => t(k)).filter((label) => !used.includes(label)).map((label) => (
              <button key={label} type="button" className={s.dashed} onClick={() => ed.setDraft({ ...d, lines: [...d.lines, { label, text: "" }] })}><Plus />{label}</button>
            ))}
            <button type="button" className={s.dashed} onClick={() => ed.setDraft({ ...d, lines: [...d.lines, { label: "", text: "", custom: true }] })}><Plus />{t("ideas.cardCustom")}</button>
          </div>
        </>
      ) : (
        // The main text is the description above; the context is one line until opened (Kevin, 7 Dec 2026).
        <Fold summary={t("team.ideaContext")} meta={c.lines.map((l) => l.label).join(" · ") || undefined} name="idea-context">
          {c.context && <p className={s.ctx}>{c.context}</p>}
          {c.lines.length > 0 && <Lines lines={c.lines} />}
        </Fold>
      )}
    </section>
  );
}
