"use client";
// Who the idea affects: the teams and people, each with why where the analysis said so; while edited, chips
// to remove and a tray of the company's departments to add.
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Fold } from "@/components/ui/elements";
import { dbl, own } from "./ideaEditing";
import { Plus, X } from "./ideaIcons";
import { Head, OwnButtons } from "./IdeaPartBits";
import type { IdeaEditor } from "./useIdeaEditor";
import s from "./IdeaPage.module.css";

export function IdeaAffects({ ed, depts, whyOf }: { ed: IdeaEditor; depts: readonly string[]; whyOf: (name: string) => string | null }) {
  const t = useT();
  const c = ed.content, d = ed.draft;
  const [tray, setTray] = useState(false);
  const hint = t("team.ideaDoubleClick");
  return (
    <section className={s.sec} data-tone="affects" data-open={own(ed, "affects")} {...dbl(ed, "affects", hint)}>
      {ed.editing("affects") && <Head label={t("team.ideaAffects")}><OwnButtons ed={ed} part="affects" /></Head>}
      {ed.editing("affects") ? (
        <>
          <div className={s.chips}>
            {d.affects.map((a) => <span key={a} className={s.chip}>{a}<X what={a} onClick={() => ed.setDraft({ ...d, affects: d.affects.filter((x) => x !== a) })} /></span>)}
            <button type="button" className={s.dashed} aria-expanded={tray} onClick={() => setTray(!tray)}><Plus />{t("ideas.cardAdd")}</button>
          </div>
          {tray && (
            <div className={s.tray}>
              {depts.filter((x) => !d.affects.includes(x)).map((x) => <button key={x} type="button" className={s.trayBtn} onClick={() => ed.setDraft({ ...d, affects: [...d.affects, x] })}><Plus />{x}</button>)}
            </div>
          )}
        </>
      ) : (
        // One row per team or person, with why it is affected where the analysis said so; folded to its names (DESIGN_RULES §9).
        <Fold summary={t("team.ideaAffects")} meta={c.affects.join(", ")} name="idea-affects">
          <div className={s.tintList}>
            {c.affects.map((a) => (
              <div key={a} className={s.tintRow}><span className={s.tintChip}>{a}</span>{whyOf(a) && <span className={s.why}>{whyOf(a)}</span>}</div>
            ))}
          </div>
        </Fold>
      )}
    </section>
  );
}
