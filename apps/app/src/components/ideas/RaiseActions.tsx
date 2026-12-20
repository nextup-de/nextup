"use client";
// The raise composer's toolbar of actions (RaiseMenu.tsx lists them). Props in, JSX out.
import { useRef } from "react";
import { useT } from "@/i18n/client";
import { Icon } from "./raiseIcons";
import type { ActionRow, MenuView } from "./RaiseMenu";
import s from "./Raise.module.css";

// The actions as a row of buttons in the composer's toolbar: each opens its own panel right under it, and the
// file button opens the file picker itself. A button says its choice ("Affected · 2", "Private"); its name stays
// in the accessible name and the tooltip. One with a choice is tinted. In the chat they are icons only (CSS).
export function RaiseActions({ rows, open, onOpen, menu, onAddFiles, compact }: {
  rows: ActionRow[];
  open: MenuView | null;
  onOpen: (v: MenuView) => void;
  menu: React.ReactNode;
  onAddFiles: (files: FileList | null) => void;
  compact?: boolean; // the chat: icons only
}) {
  const t = useT();
  const pick = useRef<HTMLInputElement>(null);
  const at = open === "visPick" ? "vis" : open;
  return (
    <div className={s.adds} data-compact={compact || undefined} role="group" aria-label={t("ideas.menuAddToIdea")}>
      {rows.map(([v, icon, name, set, shown]) => (
        <span key={v} className={s.addWrap}>
          <button type="button" className={s.add} data-set={set} title={name} aria-label={v === "file" ? name : `${name}: ${shown}`}
            aria-expanded={v === "file" ? undefined : at === v} onClick={() => (v === "file" ? pick.current?.click() : onOpen(v))}>
            <Icon name={icon} size={16} />
            <span className={s.addLabel}>{shown}</span>
            {v === "vis" && <Icon name="down" size={10} width={2.6} className={s.addChevron} />}
          </button>
          {at === v && menu}
        </span>
      ))}
      <input ref={pick} className={s.hidden} type="file" multiple accept="image/*,.pdf" onChange={(e) => { onAddFiles(e.target.files); e.target.value = ""; }} />
    </div>
  );
}
