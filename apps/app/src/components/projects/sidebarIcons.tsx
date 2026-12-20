// The Projects sidebar's marks and icons (the Paper design's paths): one icon set, shared by its rows and menus.
import type { PageIcon, Ring } from "@/features/projects/sidebar";
import type { PageIconKey } from "@/features/projects/types";
import s from "./ProjectsSidebar.module.css";

export function Svg({ size, fill, children }: { size: number; fill?: boolean; children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" fill={fill ? "currentColor" : "none"}
      stroke={fill ? "none" : "currentColor"} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
  );
}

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

const People = () => <Svg size={16}><circle cx="6" cy="5.8" r="2.3" /><path d="M2 13C2.4 10.9 4 9.8 6 9.8C8 9.8 9.6 10.9 10 13" /><path d="M10.6 3.8C11.8 4 12.6 4.9 12.6 6C12.6 7.1 11.8 8 10.6 8.2M12 9.9C13.2 10.3 13.9 11.4 14.1 12.6" /></Svg>;

export function TabIcon({ k }: { k: string }) {
  switch (k) {
    case "board": return <Svg size={16}><rect x="2.5" y="2.5" width="11" height="11" rx="2" /><path d="M6.2 2.5V13.5M9.8 2.5V13.5" /></Svg>;
    case "team": return <People />;
    case "results": return <Svg size={16}><circle cx="8" cy="8" r="5.6" /><circle cx="8" cy="8" r="2.4" /></Svg>;
    case "activity": return <Svg size={16}><path d="M2 8.4H4.8L6.6 4L9.4 12L11.2 8.4H14" /></Svg>;
    case "files": return <Svg size={16}><path d="M2.5 4.4C2.5 3.6 3.1 3 3.9 3H6.4L7.8 4.6H12.1C12.9 4.6 13.5 5.2 13.5 6V11.6C13.5 12.4 12.9 13 12.1 13H3.9C3.1 13 2.5 12.4 2.5 11.6Z" /></Svg>;
    default: return <Svg size={16}><path d="M2.8 7.2L8 2.8L13.2 7.2V13H2.8Z" /><path d="M6.4 13V9.6H9.6V13" /></Svg>;
  }
}

export function PageGlyph({ icon }: { icon: PageIcon | PageIconKey }) {
  switch (icon) {
    case "home": return <TabIcon k="overview" />;
    case "board": return <TabIcon k="board" />;
    case "target": return <TabIcon k="results" />;
    case "folder": return <TabIcon k="files" />;
    case "people": return <People />;
    case "pulse": return <TabIcon k="activity" />;
    case "list": return <Svg size={16}><path d="M6 4H13M6 8H13M6 12H13M3 4H3.1M3 8H3.1M3 12H3.1" /></Svg>;
    case "calendar": return <Svg size={16}><rect x="2.5" y="3.5" width="11" height="10" rx="2" /><path d="M2.5 6.5H13.5M5.5 2V5M10.5 2V5" /></Svg>;
    case "timeline": return <Svg size={16}><path d="M3 3V13M3 5H9M6 8H13M5 11H10" /></Svg>;
    case "inbox": return <Svg size={16}><path d="M2.5 9.5L4 3.5H12L13.5 9.5V13H2.5ZM2.5 9.5H5.5L6.5 11H9.5L10.5 9.5H13.5" /></Svg>;
    case "checklist": return <Svg size={16}><path d="M2.8 4.6L4 5.8L6 3.6M2.8 10.2L4 11.4L6 9.2" /><path d="M8.2 4.8H13.2M8.2 10.4H13.2" /></Svg>;
    case "table": return <Svg size={16}><rect x="2.5" y="3" width="11" height="10" rx="1.6" /><path d="M2.5 6.4H13.5M2.5 9.7H13.5M6.4 6.4V13" /></Svg>;
    case "link": return <Svg size={16}><path d="M6.8 9.2L9.2 6.8M7.6 4.6L8.6 3.6C9.8 2.4 11.6 2.4 12.6 3.4C13.6 4.4 13.6 6.2 12.4 7.4L11.4 8.4M8.4 11.4L7.4 12.4C6.2 13.6 4.4 13.6 3.4 12.6C2.4 11.6 2.4 9.8 3.6 8.6L4.6 7.6" /></Svg>;
    case "flag": return <Svg size={16}><path d="M3.5 14V2.8M3.5 3H12L10.2 6L12 9H3.5" /></Svg>;
    case "star": return <Svg size={16}><path d="M8 2.6L9.6 6L13.2 6.4L10.5 8.8L11.3 12.4L8 10.5L4.7 12.4L5.5 8.8L2.8 6.4L6.4 6Z" /></Svg>;
    case "chat": return <Svg size={16}><path d="M2.8 4.2C2.8 3.4 3.4 2.8 4.2 2.8H11.8C12.6 2.8 13.2 3.4 13.2 4.2V9.6C13.2 10.4 12.6 11 11.8 11H6.4L3.6 13.2V11H4.2" /></Svg>;
    case "box": return <Svg size={16}><path d="M2.8 5L8 2.6L13.2 5V11L8 13.4L2.8 11Z" /><path d="M2.8 5L8 7.4L13.2 5M8 7.4V13.4" /></Svg>;
    default: return <Svg size={16}><path d="M4 2.5H9.4L12 5.1V13.5H4Z" /><path d="M6 8H10M6 10.4H9" /></Svg>;
  }
}
