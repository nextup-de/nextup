"use client";
import Link from "next/link";
import { useGlide } from "../useGlide";
import s from "./OverviewList.module.css";

/** A title in the overview that glides while the mouse is over its row or card. */
export function GlideTitle({ className, href, label, children }: { className: string; href: string; label: string; children: React.ReactNode }) {
  const glide = useGlide<HTMLAnchorElement>("[data-glide-host]");
  return <Link className={className} href={href} aria-label={label} {...glide}><span className={s.glideText}>{children}</span></Link>;
}
