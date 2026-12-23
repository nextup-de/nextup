"use client";
// Step 2 of the "New page" dialog: the name, the icon and the order of the tools.
import { useEffect, useRef } from "react";
import { LIMITS, PAGE_ICON_KEYS, suggestPageName } from "@/features/projects/pages";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import { Glyph } from "./Glyph";
import { ToolOrder } from "./ToolOrder";
import type { PageWizard } from "./usePageWizard";
import s from "./AddPageDialog.module.css";

export function NamePageStep({ w }: { w: PageWizard }) {
  const t = useT();
  const { state, dispatch, locked } = w;
  const name = useRef<HTMLInputElement>(null);
  useEffect(() => { name.current?.focus(); }, []);
  const suggestions = suggestPageName(state.picks.map((pick) => pick.kind)) as MessageKey[];
  return (
    <div className={s.naming}>
      <label className={s.label}>
        {t("projectPages.pageName")}
        <input
          ref={name} value={state.name} maxLength={LIMITS.titleMax} placeholder={t(suggestions[0])} disabled={locked} aria-describedby="page-name-hint"
          onChange={(event) => dispatch({ type: "name", name: event.target.value })}
        />
      </label>
      <p id="page-name-hint" className={s.hint}>{t("projectPages.pageNameHint")}</p>
      <div className={s.suggestions}>
        <span>{t("projectPages.nameSuggestions")}</span>
        {suggestions.map((key) => <button key={key} type="button" disabled={locked} onClick={() => dispatch({ type: "name", name: t(key) })}>{t(key)}</button>)}
      </div>
      <fieldset className={s.icons} disabled={locked}>
        <legend>{t("projectPages.sidebarIcon")}</legend>
        {PAGE_ICON_KEYS.map((icon) => (
          <button
            key={icon} type="button" aria-label={t("projectPages.chooseIconLabel", { icon })} aria-pressed={state.icon === icon}
            onClick={() => dispatch({ type: "icon", icon })}
          >
            <Glyph icon={icon} />
          </button>
        ))}
      </fieldset>
      <section>
        <h3>{t("projectPages.toolsInOrder")}</h3>
        <ToolOrder w={w} preview={false} />
        {w.jiraProject !== null && w.syncsPicked && <p className={s.hint}>{t("projectPages.jiraToolsHint", { project: w.jiraProject })}</p>}
      </section>
    </div>
  );
}
