// The Feed's small marks (FeedView): a quiet count, and the Support button's two icons.
// A count beside a label: nothing at 0 (lib/utils/quiet.ts).
export const quietCount = (n: number, className: string) => (n > 0 ? <span className={className}>{n}</span> : null);

export function UpArrow({ size, w }: { size: number; w: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>;
}
export function Check({ size }: { size: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
}
