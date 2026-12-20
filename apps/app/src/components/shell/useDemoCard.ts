"use client";
// The demo controls card's own place (DemoControls.tsx): folded to a pill or open (remembered in this browser),
// dragged by its grip out of the dev column and back, the Dev column stepping aside, and its menu.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const FOLDED = "nextup.demo.card.folded.v1"; // whether the card is folded, in this browser
const EDGE = 8; // a dragged card never goes closer to the window's edge than this
const GAP = 8; // the Dev button keeps this far from a card that would cover it

let folded: boolean | null = null;
const foldSubs = new Set<() => void>();
const getFolded = () => {
  if (folded === null) { try { folded = localStorage.getItem(FOLDED) === "1"; } catch { folded = false; } }
  return folded;
};
const setFolded = (on: boolean) => {
  folded = on;
  try { localStorage.setItem(FOLDED, on ? "1" : "0"); } catch { /* private mode: until the reload */ }
  foldSubs.forEach((f) => f());
};
const subscribeFolded = (f: () => void) => { foldSubs.add(f); return () => { foldSubs.delete(f); }; };

type Spot = { x: number; y: number }; // the dragged card's top-left corner
// Where the card was dragged to, for this page load: kept from one page of the demo to the next, gone on a reload.
let kept: Spot | null = null;

// The card out of the dev column, at `p`, kept inside the window. Returns where it went.
function placeCard(el: HTMLElement, p: Spot): Spot {
  const x = Math.min(Math.max(EDGE, p.x), window.innerWidth - el.offsetWidth - EDGE);
  const y = Math.min(Math.max(EDGE, p.y), window.innerHeight - el.offsetHeight - EDGE);
  el.dataset.moved = "true";
  Object.assign(el.style, { left: x + "px", top: y + "px" });
  return { x, y };
}
// Back in the dev column, under the Dev button.
function unplaceCard(el: HTMLElement) {
  delete el.dataset.moved;
  Object.assign(el.style, { left: "", top: "" });
}
// The dev column (DevPanel.tsx: the Dev button, and its panel when open) stays in its corner - unless the
// dragged card covers it: then it steps up to just above the card, or below it when there is no room above.
function dodge(col: HTMLElement, card: HTMLElement) {
  col.style.bottom = "";
  if (card.dataset.moved !== "true") return;
  const c = card.getBoundingClientRect(), r = col.getBoundingClientRect();
  if (r.right <= c.left - GAP || r.left >= c.right + GAP || r.bottom <= c.top - GAP || r.top >= c.bottom + GAP) return;
  const h = window.innerHeight;
  col.style.bottom = (c.top - GAP - r.height >= EDGE ? h - c.top + GAP : Math.max(EDGE, h - c.bottom - GAP - r.height)) + "px";
}

export function useDemoCard() {
  const isFolded = useSyncExternalStore(subscribeFolded, getFolded, () => false);
  const [menu, setMenu] = useState<"up" | "down" | null>(null); // open, above or below the card
  const [moved, setMoved] = useState(() => kept !== null); // dragged out of the dev column (until a reload or the reset)
  const card = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);

  // Where it was on the last page; inside the window when the window shrinks or the card unfolds; the Dev
  // button out of its way whenever either of them changes size (the Dev panel opening, the card folding).
  useEffect(() => {
    const el = card.current, col = el?.parentElement;
    if (!el || !col) return;
    const again = () => { if (kept) kept = placeCard(el, kept); dodge(col, el); };
    again();
    const sizes = new ResizeObserver(again);
    sizes.observe(el);
    sizes.observe(col);
    window.addEventListener("resize", again);
    return () => { sizes.disconnect(); window.removeEventListener("resize", again); col.style.bottom = ""; };
  }, []);

  // Only the grip drags.
  const onGripDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (e.button !== 0 || !card.current) return;
    const r = card.current.getBoundingClientRect();
    drag.current = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault(); // no text selection while dragging
    setMenu(null);
  };
  const onGripMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    const d = drag.current, el = card.current, col = el?.parentElement;
    if (!d || d.id !== e.pointerId || !el || !col) return;
    kept = placeCard(el, { x: e.clientX - d.dx, y: e.clientY - d.dy });
    dodge(col, el);
    if (!moved) setMoved(true);
  };
  const onGripUp = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (drag.current && drag.current.id === e.pointerId) drag.current = null;
  };
  const resetSpot = () => {
    const el = card.current, col = el?.parentElement;
    kept = null; setMoved(false); setMenu(null);
    if (el) unplaceCard(el);
    if (el && col) dodge(col, el);
  };
  // Clicks on the card stay on the card: the app's own "click outside closes it" listeners (on document,
  // after React's) never see them.
  const keep = (e: React.SyntheticEvent) => e.nativeEvent.stopImmediatePropagation();

  // The menu closes on a click elsewhere or Escape.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => { if (card.current && !card.current.contains(e.target as Node)) setMenu(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [menu]);
  // It opens on the side of the card with room: above, unless the card was dragged near the top.
  const toggleMenu = () => setMenu((m) => (m ? null : (card.current?.getBoundingClientRect().top ?? 999) < 160 ? "down" : "up"));

  return { card, isFolded, setFolded, menu, setMenu, moved, onGripDown, onGripMove, onGripUp, resetSpot, keep, toggleMenu };
}
