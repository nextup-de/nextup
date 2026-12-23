"use client";
// Step 1 of the "New page" dialog: a ready-made page with one click, or tools picked one after the other, with a preview.
import { TOOL_GROUPS } from "@/features/projects/pages";
import { toolIcon } from "@/features/projects/page-wizard";
import type { ProjectPage, ToolKind } from "@/features/projects/types";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import { Glyph } from "./Glyph";
import { ToolOrder, ToolTag } from "./ToolOrder";
import { toolKey, type PageWizard } from "./usePageWizard";
import s from "./AddPageDialog.module.css";

function ReadyTile({ page, w }: { page: ProjectPage; w: PageWizard }) {
  const t = useT();
  const name = t(page.title as MessageKey);
  const tools = page.tools.map((tool) => w.nameOf(tool.kind)).join(" · ");
  return (
    <button type="button" className={s.readyTile} disabled={w.busy} data-ready={page.id} onClick={() => void w.addReady(page)}>
      <span className={s.glyph}><Glyph icon={page.icon} /></span>
      <span className={s.readyText}><strong>{name}</strong>{tools !== name && <span className={s.description}>{tools}</span>}</span>
    </button>
  );
}

/** One tool; a picked one carries its place in the page. */
function ToolTile({ kind, w }: { kind: ToolKind; w: PageWizard }) {
  const t = useT();
  const index = w.state.picks.findIndex((pick) => pick.kind === kind);
  const picked = index >= 0;
  const taken = w.isTaken(kind);
  return (
    <button
      type="button" className={s.tile} aria-pressed={picked} disabled={taken} title={taken ? t("projectPages.alreadyInProject") : undefined}
      onClick={() => w.dispatch({ type: picked ? "unpick" : "pick", kind })}
    >
      <span className={s.tileTop}><span className={s.glyph}><Glyph icon={toolIcon[kind]} /></span><ToolTag kind={kind} w={w} /></span>
      <strong>{w.nameOf(kind)}</strong>
      <span className={s.description}>{t(toolKey(kind, true))}</span>
      {picked && <span className={s.number}>{index + 1}</span>}
    </button>
  );
}

function PagePreview({ w }: { w: PageWizard }) {
  const t = useT();
  return (
    <aside className={s.preview} aria-label={t("projectPages.previewLabel")}>
      <h3>{t("projectPages.yourPage")}</h3>
      {w.state.picks.length
        ? <div className={s.previewPage}><ToolOrder w={w} preview /><p className={s.nextTool}>{t("projectPages.nextToolHere")}</p></div>
        : <p>{t("projectPages.pickToolsEmpty")}</p>}
    </aside>
  );
}

export function PickToolsStep({ w }: { w: PageWizard }) {
  const t = useT();
  return (
    <div className={s.body}>
      <div className={s.picker}>
        {w.ready.length > 0 && <section aria-label={t("projectPages.readyPages")}>
          <h3>{t("projectPages.readyPages")}</h3>
          <div className={s.ready}>{w.ready.map((page) => <ReadyTile key={page.id} page={page} w={w} />)}</div>
        </section>}
        {w.jiraProject !== null && <p>{t("projectPages.jiraPickerHint", { project: w.jiraProject })}</p>}
        {TOOL_GROUPS.map((group) => <section key={group.title}>
          <h3>{t(group.title as MessageKey)}</h3>
          <div className={s.tiles}>
            {group.kinds.filter((kind) => kind !== "agent" || w.agent).map((kind) => <ToolTile key={kind} kind={kind} w={w} />)}
          </div>
        </section>)}
      </div>
      <PagePreview w={w} />
    </div>
  );
}
