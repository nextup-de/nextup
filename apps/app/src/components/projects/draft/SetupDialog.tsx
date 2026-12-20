"use client";
// "Set up project" (Paper, Set up row): the draft's name and start day, the pages it starts with and who is asked to join it, in
// one window. Nothing is sent before Save; every change is then one event the draft page could send too, asked of the server's
// rules first. The goal and the baseline stay with the draft's own steps: without them the project stays a draft (Kevin, 25 Nov 2026).
import { createPortal } from "react-dom";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import styles from "./SetupDialog.module.css";
import { SetupPagesSection } from "./SetupPagesSection";
import { SetupPeopleSection } from "./SetupPeopleSection";
import { SetupProjectSection } from "./SetupProjectSection";
import { useSetupDialog } from "./useSetupDialog";

/** On the body, so the app's top bar never covers its head. */
export function SetupDialog({ p, onClose }: { p: ReducedProject; onClose: () => void }) {
  return createPortal(<Dialog p={p} onClose={onClose} />, document.body);
}

function Dialog({ p, onClose }: { p: ReducedProject; onClose: () => void }) {
  const t = useT();
  const s = useSetupDialog(p, onClose);
  const { mayName, mayStart, mayPages, mayInvite, pages, guests, named, moved, startBad, why, leaving, setLeaving, busy, error, panel, close, save } = s;

  return (
    <div className={styles.scrim} onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div ref={panel} className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="setup-title" aria-busy={busy} tabIndex={-1}>
        <header className={styles.head}>
          <span className={styles.headText}>
            <h2 id="setup-title" className={styles.title}>{t("projectDraft.setupTitle")}</h2>
            <span className={styles.sub}>{p.title}</span>
          </span>
          <button type="button" className={styles.x} aria-label={t("common.close")} onClick={close}>×</button>
        </header>

        <div className={styles.body}>
          {(mayName || mayStart) && <SetupProjectSection p={p} s={s} />}

          {mayPages && <SetupPagesSection s={s} />}

          {mayInvite && <SetupPeopleSection p={p} s={s} />}
        </div>

        <footer className={styles.foot}>
          {error && <span className="nh-error" role="alert">{error}</span>}
          {leaving ? (
            <>
              <span className={styles.ask}>{t("projectDraft.setupLeave")}</span>
              <button type="button" className="nh-btn nh-btn-ghost" onClick={onClose}>{t("projectDraft.setupDiscard")}</button>
              <button type="button" className="nh-btn nh-btn-primary" onClick={() => setLeaving(false)}>{t("projectDraft.setupKeep")}</button>
            </>
          ) : (
            <>
              <button type="button" className="nh-btn nh-btn-ghost" disabled={busy} onClick={close}>{t("common.cancel")}</button>
              <button type="button" className="nh-btn nh-btn-primary" disabled={busy || (!pages.length && !guests.length && !named && !moved) || (moved && (startBad || !why.trim()))} onClick={save}>{t(busy ? "projectDraft.setupSaving" : "projectDraft.setupSave")}</button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
