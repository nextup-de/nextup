"use client";
import { useEffect, useRef, useState } from "react";
import styles from "./IdeaDetail.module.css";
import { useT } from "@/i18n/client";

/** The text in three lines, with "Read more" when it runs longer. */
export function Clamped({ text }: { text: string }) {
  const t = useT();
  const ref = useRef<HTMLParagraphElement>(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setLong(el.scrollHeight > el.clientHeight + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, [text]);
  return (
    <>
      <p ref={ref} className={styles.lede} data-clamped={open ? undefined : "true"}>{text}</p>
      {long || open ? <button type="button" className={styles.readMore} aria-expanded={open} onClick={() => setOpen((v) => !v)}>{t(open ? "leader.showLess" : "leader.readMore")}</button> : null}
    </>
  );
}
