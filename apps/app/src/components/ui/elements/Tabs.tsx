import Link from "next/link";
import s from "./elements.module.css";

export type TabItem = { key: string; label: string; href: string; count?: number };

/** Views of one list. The current tab has aria-current. */
export function Tabs({ items, current, label }: { items: readonly TabItem[]; current: string; label: string }) {
  return (
    <nav className={s.tabs} aria-label={label}>
      {items.map((tab) => (
        <Link key={tab.key} href={tab.href} className={s.tab} aria-current={tab.key === current ? "page" : undefined}>
          {tab.label}
          {tab.count ? <span className={s.tabCount}>{tab.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
