"use client";
import { DialogPanel } from "../DialogPanel";
import s from "./elements.module.css";

/** A panel from the right for adding or editing one thing. A phone gets the full width. */
export function EditDrawer({ title, closeLabel, onClose, foot, testId, children }: {
  title: string; closeLabel: string; onClose: () => void; foot?: React.ReactNode; testId?: string; children: React.ReactNode;
}) {
  return (
    <div className={s.scrim} onClick={onClose}>
      <DialogPanel onEscape={onClose} className={s.drawer} aria-label={title} data-testid={testId} onClick={(e) => e.stopPropagation()}>
        <div className={s.drawerHead}>
          <h2 className={s.drawerTitle}>{title}</h2>
          <button type="button" className={s.close} aria-label={closeLabel} onClick={onClose}>×</button>
        </div>
        <div className={s.drawerBody}>{children}</div>
        {foot ? <div className={s.drawerFoot} data-bottom-bar="">{foot}</div> : null}
      </DialogPanel>
    </div>
  );
}
