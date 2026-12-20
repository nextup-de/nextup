"use client";
// A case's screenshot full size, over the page: the next one, or close.
import { createPortal } from "react-dom";
import { useT } from "@/i18n/client";
import type { Shot } from "@/lib/shots";
import styles from "./CaseDetailView.module.css";

export function CaseLightbox({ shots, big, setBig }: { shots: Shot[]; big: number; setBig: (i: number | null) => void }) {
  const t = useT();
  return createPortal(
    <div className={styles.lightbox} role="dialog" aria-modal="true" aria-label={shots[big].name} onClick={() => setBig(null)}
      onKeyDown={(e) => { if (e.key === "Escape") setBig(null); }} tabIndex={-1} ref={(el) => el?.focus()}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL, never fetched */}
      <img src={shots[big].url} alt={shots[big].name} onClick={(e) => e.stopPropagation()} />
      <div className={styles.lightboxBar}>
        <span>{shots[big].name} · {big + 1}/{shots.length}</span>
        {shots.length > 1 && <button type="button" onClick={(e) => { e.stopPropagation(); setBig((big + 1) % shots.length); }}>{t("dashboard.detailNext")}</button>}
        <button type="button" onClick={() => setBig(null)}>{t("common.close")}</button>
      </div>
    </div>,
    document.body,
  );
}
