"use client";
import { useGlide } from "./useGlide";
import s from "./ProjectsSidebar.module.css";

/** A sidebar label that glides while its row is hovered (as in the Ideas sidebar). */
export function Glide({ text }: { text: string }) {
  return <span className={s.label} {...useGlide<HTMLSpanElement>("a, button")}><span className={s.labelText}>{text}</span></span>;
}
