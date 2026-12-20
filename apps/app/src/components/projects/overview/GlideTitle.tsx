"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import s from "./OverviewList.module.css";

/** A title too long for its row or card glides left while the mouse is over it, so it can be read in full (as in
 *  the Ideas and Projects sidebars). How far is measured when the mouse arrives: the text's width against the box. */
export function GlideTitle({ className, href, label, children }: { className: string; href: string; label: string; children: React.ReactNode }) {
  const box = useRef<HTMLAnchorElement>(null);
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    const el = box.current, host = el?.closest("[data-glide-host]");
    if (!el || !host) return;
    const measure = () => { const inner = el.firstElementChild as HTMLElement | null; setSlide(inner ? Math.max(0, Math.ceil(inner.scrollWidth - el.clientWidth)) : 0); };
    host.addEventListener("mouseenter", measure); el.addEventListener("focus", measure);
    return () => { host.removeEventListener("mouseenter", measure); el.removeEventListener("focus", measure); };
  }, []);
  const style = slide ? ({ "--slide": `-${slide + 6}px`, "--glide": `${Math.round(400 + slide * 22)}ms` } as React.CSSProperties) : undefined;
  return <Link ref={box} className={className} href={href} aria-label={label} data-glide={slide > 0 || undefined} style={style}><span className={s.glideText}>{children}</span></Link>;
}
