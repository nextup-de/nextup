// The line icons a project page can carry in the sidebar, and the tools in the "New page" dialog.
import type { PageIconKey } from "@/features/projects/types";

const PATHS: Record<PageIconKey, React.ReactNode> = {
  home: <path d="m2 7 6-5 6 5v7H2z" />,
  board: <><rect x="2" y="2" width="12" height="12" rx="2" /><path d="M6 2v12M10 2v12" /></>,
  list: <path d="M6 4h8M6 8h8M6 12h8M2 4h1M2 8h1M2 12h1" />,
  calendar: <><rect x="2" y="3" width="12" height="11" rx="2" /><path d="M2 6h12M5 2v3M11 2v3" /></>,
  timeline: <path d="M2 4h7M5 8h9M3 12h7" />,
  flag: <path d="M3 14V2h10l-2 3 2 3H3" />,
  target: <><circle cx="8" cy="8" r="6" /><circle cx="8" cy="8" r="2" /></>,
  folder: <path d="M2 4h5l2 2h5v7H2z" />,
  link: <path d="m6 10 4-4M6 6l2-2a3 3 0 0 1 4 4l-2 2M10 10l-2 2a3 3 0 0 1-4-4l2-2" />,
  inbox: <path d="m2 10 2-7h8l2 7v3H2zM2 10h4l1 2h2l1-2h4" />,
  people: <><circle cx="6" cy="5" r="2" /><path d="M2 14v-2a4 4 0 0 1 8 0v2M11 3a2 2 0 0 1 0 4M12 9q3 0 3 5" /></>,
  pulse: <path d="M1 8h3l2-5 4 10 2-5h3" />,
  doc: <><path d="M4 2h6l3 3v9H4zM10 2v4h3M6 9h5M6 12h4" /></>,
  checklist: <path d="m2 4 1 1 2-2M7 4h7m-12 7 1 1 2-2M7 11h7" />,
  table: <><rect x="2" y="2" width="12" height="12" rx="1" /><path d="M2 6h12M2 10h12M6 2v12" /></>,
  star: <path d="m8 2 2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z" />,
  chat: <path d="M2 2h12v9H6l-4 3z" />,
  box: <path d="m2 5 6-3 6 3v7l-6 3-6-3zM2 5l6 3 6-3M8 8v7" />,
};

export function Glyph({ icon }: { icon: PageIconKey }) {
  return (
    <svg
      aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"
      fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"
    >
      {PATHS[icon]}
    </svg>
  );
}
