// The Projects sidebar's marks and icons (the Paper design's paths): one icon set, shared by its rows and menus.
import type { Ring } from "@/features/projects/sidebar";
import { People, Svg } from "@/components/team-pages/PageGlyph";
import s from "./ProjectsSidebar.module.css";

/** Planning: an empty ring; running: half; measuring: three quarters; measured: a green tick. */
export function RingMark({ ring }: { ring: Ring }) {
  if (ring === "measured") {
    return <svg className={s.ring} data-ring={ring} width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="6" fill="currentColor" /><path d="M3.6 6.2L5.2 7.8L8.4 4.4" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  }
  return (
    <svg className={s.ring} data-ring={ring} width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <circle cx="6" cy="6" r="5.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
      {ring === "running" && <path d="M6 2.6A3.4 3.4 0 0 1 6 9.4Z" fill="currentColor" />}
      {ring === "measuring" && <path d="M6 6V2.6A3.4 3.4 0 1 1 2.6 6Z" fill="currentColor" />}
    </svg>
  );
}

export function AreaIcon({ k }: { k: string }) {
  switch (k) {
    case "collaboration": return <People />;
    case "progress": return <Svg size={16}><path d="M3 13.2H13.4" /><path d="M4.6 10.8V8.4M8 10.8V4.6M11.4 10.8V6.8" strokeWidth="1.6" /></Svg>;
    default: return <Svg size={16}><rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" /><rect x="9" y="2.5" width="4.5" height="4.5" rx="1" /><rect x="2.5" y="9" width="4.5" height="4.5" rx="1" /><rect x="9" y="9" width="4.5" height="4.5" rx="1" /></Svg>;
  }
}
