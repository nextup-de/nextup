"use client";
// A list on the sidebar's draft card (SidebarCard.tsx): its actions or its attachments, the latest shown. Props in, JSX out.
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Icon, Solid } from "./raiseIcons";
import { PersonButton } from "./RaisePerson";
import type { Chip } from "./RaiseComposer";
import s from "./Raise.module.css";

export function SidebarList({ label, icon, items }: { label: string; icon: "bolt" | "file"; items: Chip[] }) {
  const t = useT();
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  const shown = all ? items : items.slice(-1);
  return (
    <div className={s.list}>
      <div className={s.listHead}>
        {icon === "bolt" ? <Solid name="bolt" size={10.5} fill="var(--nh-mute)" /> : <Icon name="file" size={10.5} stroke="var(--nh-mute)" width={2} />}
        <span className={s.listLabel}>{label}</span>
        <span className={s.listCount}>{items.length}</span>
        {items.length > 1 && (
          <button type="button" className={s.listMore} aria-expanded={all} onClick={() => setAll(!all)} title={all ? t("ideas.sideShowLess") : t("ideas.sideShowAll", { count: items.length })} aria-label={all ? t("ideas.sideShowLess") : t("ideas.sideShowAll", { count: items.length })}>
            <Icon name="down" size={9} width={2.8} />
          </button>
        )}
      </div>
      {shown.map((c) => (
        <div key={c.key} className={s.listRow}>
          {c.person && <PersonButton name={c.person} className={s.lead}>{c.lead}</PersonButton>}
          <button type="button" className={s.listOpen} onClick={c.open} title={t("ideas.composerViewEdit")}>
            {!c.person && <span className={s.lead} data-kind={c.kind} style={c.img ? { backgroundImage: `url(${c.img})` } : undefined}>{c.icon ? <Icon name={c.icon} size={11.25} /> : !c.img && c.lead}</span>}
            <span className={s.listTitle}>{c.title}</span><span className={s.listSub}>{c.sub}</span>
          </button>
          <button type="button" className={s.listX} onClick={c.remove} title={t("ideas.cardRemove")} aria-label={t("ideas.cardRemoveWhat", { what: c.title })}><Icon name="x" size={7.5} width={3} /></button>
        </div>
      ))}
    </div>
  );
}
