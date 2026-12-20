"use client";
import { useEffect, useRef, useState } from "react";
import s from "./ProjectsSidebar.module.css";

// A label too long for its row glides left while the row is hovered, so it can be read in full (as in the
// Ideas sidebar). How far is measured when the mouse arrives: the text's full width against the visible box.
export function Glide({ text }: { text: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    const el = box.current, row = el?.closest("a, button");
    if (!el || !row) return;
    const measure = () => { const inner = el.firstElementChild as HTMLElement | null; setSlide(inner ? Math.max(0, Math.ceil(inner.scrollWidth - el.clientWidth)) : 0); };
    row.addEventListener("mouseenter", measure); row.addEventListener("focus", measure);
    return () => { row.removeEventListener("mouseenter", measure); row.removeEventListener("focus", measure); };
  }, []);
  const style = slide ? ({ "--slide": `-${slide + 6}px`, "--glide": `${Math.round(400 + slide * 22)}ms` } as React.CSSProperties) : undefined;
  return <span ref={box} className={s.label} data-glide={slide > 0 || undefined} style={style}><span className={s.labelText}>{text}</span></span>;
}
