// The marks of the side view: the button that shows or hides it, and one mark per page.

function Svg({ children }: { children: React.ReactNode }) {
  return <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">{children}</svg>;
}

export const PanelIcon = () => <Svg><rect x="2" y="3" width="12" height="10" rx="2" /><path d="M6 3V13" /></Svg>;

/** One mark per page, so every label starts in the same lane as in the Projects side view. The raise page's own side view uses it too. */
export function PageIcon({ k }: { k: string }) {
  switch (k) {
    case "inbox": return <Svg><path d="M2.5 9.5L4.3 3.5H11.7L13.5 9.5V12.5H2.5V9.5Z" /><path d="M2.5 9.5H5.8C5.8 10.6 6.8 11.3 8 11.3C9.2 11.3 10.2 10.6 10.2 9.5H13.5" /></Svg>;
    case "decisions": return <Svg><circle cx="8" cy="8" r="5.5" /><path d="M5.6 8.2L7.3 9.9L10.5 6.4" /></Svg>;
    case "kpis": return <Svg><path d="M2.5 12.5L6 8.5L8.6 10.6L13.5 4.5" /><path d="M10.5 4.5H13.5V7.5" /></Svg>;
    case "profile": return <Svg><circle cx="8" cy="5.8" r="2.6" /><path d="M3 13.2C3.5 10.9 5.5 9.8 8 9.8C10.5 9.8 12.5 10.9 13 13.2" /></Svg>;
    case "reports": return <Svg><path d="M4 13.5V2.8" /><path d="M4 3.5H12L10.2 6.2L12 9H4" /></Svg>;
    case "raise": return <Svg><path d="M8 3.2V12.8M3.2 8H12.8" /></Svg>;
    case "mine": return <Svg><path d="M5.5 4.5H13M5.5 8H13M5.5 11.5H13" /><path d="M2.8 4.5H3M2.8 8H3M2.8 11.5H3" /></Svg>;
    default: return <Svg><path d="M3 13.2H13.4" /><path d="M4.6 10.8V8.4M8 10.8V4.6M11.4 10.8V6.8" strokeWidth="1.6" /></Svg>;
  }
}
