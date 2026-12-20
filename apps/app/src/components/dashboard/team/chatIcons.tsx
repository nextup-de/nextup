import s from "./Overview.module.css";

// The chats' icons (OverviewChats): a document, send, the feed's people, and the Nextup AI mark.
export const Doc = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--nh-ink-2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>
);
export const Send = () => (
  <svg className={s.svg} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
);
export const FeedIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.6-3 3-4.8 6-4.8s5.4 1.8 6 4.8" /><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.4c1.7.6 2.8 2.2 3 4.6" /></svg>
);
// Nextup AI wears the NextUp mark (public/brand/nextup-mark-black.png), as a mask.
export const AiMark = () => <span className={s.aiLogo} aria-hidden="true" />;
