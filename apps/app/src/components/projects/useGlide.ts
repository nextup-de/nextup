"use client";
// A text too long for its place glides left while the mouse is over its host (the row or the card), or while it has the
// focus, so it can be read in full. How far is measured when the mouse arrives: the text's full width against the visible
// box. The box is the element with the ref; its first child is the text. The CSS reads --slide and --glide.
import { useEffect, useRef, useState, type CSSProperties } from "react";

export function useGlide<E extends HTMLElement>(host: string) {
  const ref = useRef<E>(null);
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    const el = ref.current, over = el?.closest(host);
    if (!el || !over) return;
    // A link that glides itself takes the focus; a label in a row's button gets it through the row.
    const focused = el.matches("a, button") ? el : over;
    const measure = () => {
      const text = el.firstElementChild;
      setSlide(text ? Math.max(0, Math.ceil(text.scrollWidth - el.clientWidth)) : 0);
    };
    over.addEventListener("mouseenter", measure); focused.addEventListener("focus", measure);
    return () => { over.removeEventListener("mouseenter", measure); focused.removeEventListener("focus", measure); };
  }, [host]);
  const style = slide ? ({ "--slide": `-${slide + 6}px`, "--glide": `${Math.round(400 + slide * 22)}ms` } as CSSProperties) : undefined;
  return { ref, style, "data-glide": slide > 0 || undefined };
}
