"use client";
import { useT } from "@/i18n/client";
import type { useInboxFilter } from "./useInboxFilter";
import styles from "./InboxPage.module.css";

type Props = {
  filter: ReturnType<typeof useInboxFilter>;
  /** How many items wait to review, and how many ideas this person follows. */
  reviewCount: number;
  followingCount: number;
  onFollowing: boolean;
  anySelectable: boolean;
  selecting: boolean;
  onSelect: () => void;
};

/** Above the lists: the To review and Following tabs, Select, the search behind its icon and the order. */
export function InboxToolbar({ filter, reviewCount, followingCount, onFollowing, anySelectable, selecting, onSelect }: Props) {
  const t = useT();
  const { query, setQuery, searching, setSearching, latestFirst, setLatestFirst, setTab } = filter;
  return (
  <div className={styles.toolbar}>
    {followingCount > 0 && (
      <span className={styles.tabs} role="tablist" aria-label={t("inbox.title")}>
        <button type="button" role="tab" className={styles.tab} aria-selected={!onFollowing} onClick={() => setTab("review")} data-testid="inbox-tab-review">
          {t("inbox.tabReview")} <span className={styles.tabCount}>{reviewCount}</span>
        </button>
        <button type="button" role="tab" className={styles.tab} aria-selected={onFollowing} onClick={() => setTab("following")} data-testid="inbox-tab-following">
          {t("inbox.tabFollowing")} <span className={styles.tabCount}>{followingCount}</span>
        </button>
      </span>
    )}
    {onFollowing ? <span /> : anySelectable ? (
      <button type="button" className={styles.select} aria-pressed={selecting} onClick={onSelect} data-testid="inbox-select">{t("overload.inbox.select")}</button>
    ) : <span />}
    <span className={styles.tools}>
      {searching || query ? (
        <input
          type="search"
          className={styles.search}
          value={query}
          autoFocus
          placeholder={t("inbox.search")}
          aria-label={t("inbox.search")}
          onChange={(e) => setQuery(e.target.value)}
          onBlur={() => { if (!query.trim()) setSearching(false); }}
          onKeyDown={(e) => { if (e.key === "Escape") { setQuery(""); setSearching(false); } }}
          data-testid="inbox-search"
        />
      ) : (
        <button type="button" className={styles.tool} data-icon="true" aria-label={t("inbox.search")} onClick={() => setSearching(true)} data-testid="inbox-search-open">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m16 16 5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      )}
      <button type="button" className={styles.tool} onClick={() => setLatestFirst((v) => !v)} data-testid="inbox-sort">
        <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2.5v11M2.5 11 5 13.5 7.5 11M11 13.5v-11M8.5 5 11 2.5 13.5 5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {t(latestFirst ? "inbox.latestFirst" : "inbox.dueFirst")}
      </button>
    </span>
  </div>
  );
}
