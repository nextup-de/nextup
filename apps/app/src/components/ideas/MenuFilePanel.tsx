"use client";
// The actions menu's files panel: what is attached, and more to choose (RaiseMenu.tsx).
import { useT } from "@/i18n/client";
import { Icon } from "./raiseIcons";
import type { MenuProps } from "./RaiseMenu";
import s from "./Raise.module.css";

const extOf = (name: string) => (name.split(".").pop() || "file").slice(0, 4).toUpperCase();

export function MenuFilePanel(p: MenuProps) {
  const t = useT();
  return (
    <div className={s.files}>
      {p.files.map((f) => (
        <div key={f.id} className={s.file}>
          <span className={s.thumb} style={f.img ? { backgroundImage: `url(${f.url})` } : undefined}>{!f.img && extOf(f.name)}</span>
          <span className={s.fileName}>{f.name}</span>
          <button type="button" className={s.fileX} title={t("ideas.cardRemove")} aria-label={t("ideas.cardRemoveWhat", { what: f.name })} onClick={() => p.onRemoveFile(f.id)}><Icon name="x" size={8.25} width={3} /></button>
        </div>
      ))}
      <label className={s.drop} data-more={p.files.length > 0}>
        <Icon name="upload" size={12.75} stroke="var(--nh-ink)" />
        <span className={s.dropTitle}>{p.files.length ? t("ideas.menuAddMore") : t("ideas.menuChoose")}</span>
        <span className={s.dropSub}>{t("ideas.menuPhotosPdfs")}</span>
        <input className={s.hidden} type="file" multiple accept="image/*,.pdf" onChange={(e) => { p.onAddFiles(e.target.files); e.target.value = ""; }} />
      </label>
    </div>
  );
}
