"use client";
import { usePanel } from "./usePanel";
import s from "./elements.module.css";

/** A panel from the right for adding or editing one thing. A phone gets the full width. */
export function EditDrawer({ title, closeLabel, onClose, foot, testId, children }: {
  title: string; closeLabel: string; onClose: () => void; foot?: React.ReactNode; testId?: string; children: React.ReactNode;
}) {
  const panel = usePanel(onClose);
  return (
    <div className={s.scrim} onClick={onClose}>
      <div ref={panel} tabIndex={-1} className={s.drawer} role="dialog" aria-modal="true" aria-label={title} data-testid={testId} onClick={(e) => e.stopPropagation()}>
        <div className={s.drawerHead}>
          <h2 className={s.drawerTitle}>{title}</h2>
          <button type="button" className={s.close} aria-label={closeLabel} onClick={onClose}>×</button>
        </div>
        <div className={s.drawerBody}>{children}</div>
        {foot ? <div className={s.drawerFoot} data-bottom-bar="">{foot}</div> : null}
      </div>
    </div>
  );
}
