"use client";
import { useCallback, useRef, useState } from "react";

// Pan + zoom for the org chart: wheel zooms around the cursor, drag pans, buttons for the rest.
// A click that moved less than 4px still counts as a click on a node.
type View = { k: number; x: number; y: number };
const KMIN = 0.25, KMAX = 3;
// Below this the names cannot be read: a small canvas starts here, at the top of the chart.
const READABLE = 0.7;
const fitView = (w: number, h: number, x0: number, y0: number, x1: number, y1: number, kmax: number): View => {
  const bw = Math.max(x1 - x0, 1), bh = Math.max(y1 - y0, 1);
  const k = Math.min(kmax, (w - 24) / bw, (h - 24) / bh);
  return { k, x: (w - bw * k) / 2 - x0 * k, y: (h - bh * k) / 2 - y0 * k };
};
export function useCanvas() {
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const node = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false); // while true the canvas moves without easing
  // Measured on demand: the canvas is laid out by CSS, so its box is always current here.
  const box = () => node.current?.getBoundingClientRect() ?? null;
  const attach = useCallback((el: HTMLDivElement | null) => {
    node.current = el;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      setView((v) => {
        const k = Math.min(KMAX, Math.max(KMIN, v.k * Math.exp(-e.deltaY * 0.0015)));
        return { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
  }, []);
  const zoomBy = (f: number) => {
    const r = box();
    setView((v) => {
      const k = Math.min(KMAX, Math.max(KMIN, v.k * f)), cx = (r?.width ?? 0) / 2, cy = (r?.height ?? 0) / 2;
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
    });
  };
  // Fit a box (content units) into the canvas with a little margin; never closer than kmax.
  const fitBox = useCallback((x0: number, y0: number, x1: number, y1: number, kmax = KMAX) => {
    const r = node.current?.getBoundingClientRect();
    if (!r?.width || !r.height) return;
    setView(fitView(r.width, r.height, x0, y0, x1, y1, kmax));
  }, []);
  // The first view: all of the chart when it can be read like that, else the top of it at a readable size.
  const startAt = useCallback((w: number, h: number, topX: number) => {
    const r = node.current?.getBoundingClientRect();
    if (!r?.width || !r.height) return;
    const fitted = fitView(r.width, r.height, 0, 0, w, h, 1.6);
    setView(fitted.k >= READABLE ? fitted : { k: READABLE, x: r.width / 2 - topX * READABLE, y: 12 });
  }, []);
  const swallow = useRef(false); // the click that ends a drag must not select a node
  // Pointer capture would retarget the click to the canvas and nodes would stop being clickable,
  // so the drag follows the pointer on window instead.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as Element).closest("button")) return;
    const d = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
    drag.current = d;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 4) return;
      if (!d.moved) setDragging(true);
      d.moved = true;
      setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      swallow.current = d.moved;
      drag.current = null;
      setDragging(false);
      if (d.moved) setTimeout(() => { swallow.current = false; }, 0); // only the click that follows this release
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => { if (swallow.current) { swallow.current = false; e.stopPropagation(); e.preventDefault(); } };
  return { attach, view, dragging, zoomBy, fitBox, startAt, handlers: { onPointerDown, onClickCapture } };
}
