import s from "./OverviewList.module.css";

/** The search words, marked in blue where they occur (2.3). */
export function Marked({ text, q }: { text: string; q: string }) {
  const words = q.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return <>{text}</>;
  const parts = text.split(new RegExp("(" + words.join("|") + ")", "gi"));
  return <>{parts.map((part, k) => (k % 2 === 1 ? <mark key={k} className={s.mark}>{part}</mark> : part))}</>;
}
