"use client";
import { useT } from "@/i18n/client";
import { SearchIcon } from "./overviewIcons";
import s from "./OverviewList.module.css";

export function NoMatch({ q, onClear }: { q: string; onClear: () => void }) {
  const t = useT();
  return (
    <div className={s.noMatch}>
      <SearchIcon big />
      <b>{t("projects.ovNoMatchTitle", { q })}</b>
      <div className={s.noMatchActions}>
        <button type="button" className={s.soft} onClick={onClear}>{t("projects.ovClearSearch")}</button>
      </div>
    </div>
  );
}
