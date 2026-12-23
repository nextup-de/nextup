"use client";
// The bar's places in their pill: the current one under the blue thumb, each with its badge of what waits on this person.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { followingTotal, inboxTotal } from "@/components/dashboard/derive";
import { useLook, useShell } from "@/components/workspace/contexts";
import { visibleSimpleNav } from "@/config/nav";
import { decisionsWaiting } from "@/features/metrics";
import { useT } from "@/i18n/client";
import { navLabel } from "./NavSearch";
import { litPlaces, type ShellPlace } from "./shellPlace";
import styles from "./SimpleShell.module.css";

/** `hidden`: the search is open over the pill. */
export function MainNav({ place, hidden }: { place: ShellPlace; hidden: boolean }) {
  const look = useLook();
  const { setPop } = useShell();
  const t = useT();
  const pathname = usePathname();
  const { prefix } = look.tenant;
  // The blue thumb slides under the current place: measured from the active link, re-measured on resize.
  const navRef = useRef<HTMLElement>(null);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const on = nav.querySelector<HTMLElement>('[aria-current="page"]');
      setThumb(on ? { x: on.offsetLeft, w: on.offsetWidth } : null);
      // On a phone five places scroll inside the pill: keep the current one in view.
      if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, on.offsetLeft + on.offsetWidth / 2 - nav.clientWidth / 2);
    };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(nav);
    nav.querySelectorAll<HTMLElement>("a").forEach((a) => ro.observe(a)); // the links reflow before the nav does
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [pathname, look.role]);
  // Badges: what is waiting on this person right now.
  const counts = { inbox: inboxTotal(look), decisions: decisionsWaiting(look.D).length, following: followingTotal(look) };
  const places = visibleSimpleNav(look.role, look.flag, counts);
  const lit = litPlaces(place, pathname.slice(prefix.length), places.some((x) => x.href === "/ideas"));

  return (
    <nav ref={navRef} className={styles.nav} aria-label={t("shell.navMain")} inert={hidden} aria-hidden={hidden}>
      {thumb && <span className={styles.navThumb} style={{ transform: "translateX(" + thumb.x + "px)", width: thumb.w }} aria-hidden="true" />}
      {places.map((n) => {
        const href = prefix + n.href;
        const active = pathname === href || pathname.startsWith(href + "/") || lit.has(n.href);
        const waiting = n.count ? counts[n.count] : 0;
        return (
          <Link key={n.href} href={href} className={styles.navItem} data-active={active ? "true" : undefined}
            aria-current={active ? "page" : undefined} onClick={() => setPop(null)}>
            {navLabel(t, n.label)}{waiting > 0 && <span className={styles.navCount}>{waiting}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
