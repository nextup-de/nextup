"use client";
// The frame of a sheet over the raise chat (IdeaSheet.tsx, AnalysisSheet in RaiseSheets.tsx): the column, its close
// button, and the paper the analysis sits on. Props in, JSX out.
import { Icon } from "./raiseIcons";
import s from "./Raise.module.css";

export function SheetFrame({ closeLabel, onClose, an, children }: { closeLabel: string; onClose: () => void; an?: boolean; children: React.ReactNode }) {
  return (
    <div className={s.sheet}>
      <div className={s.sheetCol}>
        <div className={s.closeRow}>
          <button type="button" className={s.close} onClick={onClose} title={closeLabel} aria-label={closeLabel}><Icon name="x" size={13.5} stroke="var(--nh-brand-ink)" width={2.4} /></button>
        </div>
        {an === undefined ? children : <div className={s.paper} data-an={an}>{children}</div>}
      </div>
    </div>
  );
}
