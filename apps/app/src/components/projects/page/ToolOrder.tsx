"use client";
// The picked tools in their order: small pictures beside the picker, a list with remove buttons in the naming step.
import { useRef } from "react";
import { isJiraTool } from "@/features/projects/pages";
import { toolIcon } from "@/features/projects/page-wizard";
import type { ToolKind } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { Glyph } from "./Glyph";
import type { PageWizard } from "./usePageWizard";
import s from "./AddPageDialog.module.css";

/** Where a tool's data lives, shown only when the company has a Jira project. */
export function ToolTag({ kind, w }: { kind: ToolKind; w: PageWizard }) {
  const t = useT();
  if (w.jiraProject === null) return null;
  const fromJira = isJiraTool(kind);
  return (
    <span className={s.tag} data-jira={fromJira || undefined} title={kind === "milestones" ? t("projectJsy.tagMilestonesTitle") : undefined}>
      {fromJira && <span aria-hidden="true">⟳ </span>}
      {t(fromJira ? "projectPages.tagJira" : "projectPages.tagNextUpOnly")}
    </span>
  );
}

/** Dragged with the mouse, or moved with the arrow keys on the handle. */
export function ToolOrder({ w, preview }: { w: PageWizard; preview: boolean }) {
  const t = useT();
  const drag = useRef<number | null>(null);
  const { state, dispatch, locked, nameOf } = w;
  const reorder = (from: number, to: number) => dispatch({ type: "reorder", from, to });

  const onDrop = (event: React.DragEvent, at: number) => {
    event.preventDefault();
    if (drag.current !== null && !locked) reorder(drag.current, at);
    drag.current = null;
  };
  const onArrow = (event: React.KeyboardEvent, at: number) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    reorder(at, at + (event.key === "ArrowUp" ? -1 : 1));
  };

  return (
    <ol className={preview ? s.previewStack : s.order} aria-label={t("projectPages.toolOrderLabel")}>
      {state.picks.map(({ kind }, i) => (
        <li
          key={kind}
          draggable={!locked}
          onDragStart={(event) => { drag.current = i; event.dataTransfer.setData("text/plain", String(i)); }}
          onDragEnd={() => { drag.current = null; }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => onDrop(event, i)}
        >
          <button
            type="button" className={s.drag} disabled={locked} aria-label={t("projectPages.dragToolLabel", { tool: nameOf(kind) })}
            onKeyDown={(event) => onArrow(event, i)}
          >⠿</button>
          <span className={s.position}>{i + 1}</span>
          <Glyph icon={toolIcon[kind]} />
          <span className={s.toolName}>{nameOf(kind)}</span>
          {preview ? <div className={s.miniature} data-kind={kind} aria-hidden="true"><i /><i /><i /></div> : <>
            <ToolTag kind={kind} w={w} />
            <button
              type="button" disabled={locked} aria-label={t("projectPages.removePickedToolLabel", { tool: nameOf(kind) })}
              onClick={() => dispatch({ type: "drop", kind })}
            >×</button>
          </>}
        </li>
      ))}
    </ol>
  );
}
