// The Overview list's three icons: search (also big, for "no match"), grid and list.
import s from "./OverviewList.module.css";

export const SearchIcon = ({ big }: { big?: boolean }) => (
  <svg className={big ? s.bigIcon : undefined} width={big ? 36 : 14} height={big ? 36 : 14} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={big ? 1.1 : 1.4} strokeLinecap="round" aria-hidden="true"><circle cx="6" cy="6" r="4.5" /><path d="M9.5 9.5L13 13" /></svg>
);
export const GridIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><rect x="1" y="1" width="5" height="5" rx="1" /><rect x="8" y="1" width="5" height="5" rx="1" /><rect x="1" y="8" width="5" height="5" rx="1" /><rect x="8" y="8" width="5" height="5" rx="1" /></svg>
);
export const ListIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true"><path d="M4.5 3h8M4.5 7h8M4.5 11h8" /><circle cx="1.6" cy="3" r=".5" /><circle cx="1.6" cy="7" r=".5" /><circle cx="1.6" cy="11" r=".5" /></svg>
);
