"use client";
import { Fragment } from "react";
import { useT } from "@/i18n/client";
import { Fold } from "@/components/ui/elements";
import type { IdeaWho } from "./IdeaPage";
import { IdeaAffects } from "./IdeaAffects";
import { IdeaContextSection } from "./IdeaContextSection";
import { IdeaFiles } from "./IdeaFiles";
import { dbl, focusEnd } from "./ideaEditing";
import { Lock } from "./ideaIcons";
import { OwnButtons } from "./IdeaPartBits";
import type { IdeaEditor } from "./useIdeaEditor";
import s from "./IdeaPage.module.css";

/** The idea's parts, in the raise card's order, and Who last. `whyOf`: why a team or person is affected (reading only). */
export function IdeaSections({ ed, who, depts, whyOf, after }: {
  ed: IdeaEditor; who: IdeaWho; depts: readonly string[]; whyOf: (name: string) => string | null;
  /** What follows Attachments before Who (the versions, what was added since). */
  after?: React.ReactNode;
}) {
  const t = useT();
  const c = ed.content, d = ed.draft;
  const hint = t("team.ideaDoubleClick");

  return (
    <div className={s.sections} data-all={ed.all || undefined}>
      {ed.editing("description") ? (
        <div className={s.fieldWrap}>
          <textarea className={s.descField} rows={2} value={d.description} ref={ed.editing("title") ? undefined : focusEnd} aria-label={t("ideas.cardDescription")} placeholder={t("ideas.cardDescPlaceholder")}
            onChange={(e) => ed.setDraft({ ...d, description: e.target.value })} />
          <OwnButtons ed={ed} part="description" />
        </div>
      ) : <p className={s.desc} {...dbl(ed, "description", hint)}>{c.description}</p>}

      {/* A part with nothing in it is not drawn unless it is being edited (DESIGN_RULES §1, §9); the pencil opens every part. */}
      {(ed.editing("affects") || c.affects.length > 0) && <IdeaAffects ed={ed} depts={depts} whyOf={whyOf} />}

      {(ed.editing("context") || !!c.context || c.lines.length > 0) && <IdeaContextSection ed={ed} />}

      {(ed.editing("files") || c.files.length > 0) && <IdeaFiles ed={ed} />}

      {after}

      {/* Who: set by the routing map and read only, folded (DESIGN_RULES §9). The raiser is named above the title, the desk and its date in the
          answer-by panel, so they are not repeated here. */}
      <section className={s.sec} data-tone="who" data-dim={ed.all || undefined}>
        <Fold summary={t("team.ideaWho")} meta={<span className={s.locked}><Lock />{t("team.ideaRoutingMap")}</span>} name="idea-who">
        <div className={s.tintLines}>
          {who.team && <><span className={s.tintLabel}>{t("team.ideaTeam")}</span><span className={s.tintText}>{who.team}</span></>}
          {who.routing.map((r, k) => (
            <Fragment key={r.name + k}>
              <span className={s.tintLabel}>{k === 0 ? t("team.ideaResponsible") : t("team.ideaNextInLine")}</span>
              <span className={s.tintText}>{r.name}{r.role ? " · " + r.role : ""}{r.why && <span className={s.why}>{r.why}</span>}</span>
            </Fragment>
          ))}
          {who.lines.map((l) => <Fragment key={l.label}><span className={s.tintLabel}>{l.label}</span><span className={s.tintText}>{l.text}</span></Fragment>)}
        </div>
        </Fold>
      </section>
    </div>
  );
}
