"use client";
// The board's filter: everyone, mine, nobody's, or one owner's face; and how many cards the filter hides.
import { PersonFace } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import type { teamOf } from "./parts";
import styles from "./Projects.module.css";

export function BoardFilters({ filter, setFilter, owners, hidden }: { filter: string; setFilter: (f: string) => void; owners: ReturnType<typeof teamOf>; hidden: number }) {
  const t = useT();
  return (
    <div className={styles.filters} role="group" aria-label={t("projects.filterLabel")}>
      {[["all", t("projects.filterAll")], ["mine", t("projects.filterMine")], ["unowned", t("projects.noOwner")]].map(([k, label]) => (
        <button key={k} type="button" className={styles.filter} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
      ))}
      {owners.map(({ userId, name: n }) => (
        <button key={userId} type="button" className={styles.filterFace} aria-pressed={filter === userId} onClick={() => setFilter(filter === userId ? "all" : (userId as string))} aria-label={t("projects.filterOnly", { name: n })} title={n}>
          <PersonFace name={n} size="sm" />
        </button>
      ))}
      {hidden > 0 && <span className={styles.hint}>{t("projects.filterHidden", { count: hidden })}</span>}
    </div>
  );
}
