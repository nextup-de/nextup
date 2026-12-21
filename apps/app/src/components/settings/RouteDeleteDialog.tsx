"use client";
// Asks before a route is deleted.
import type { RuleRow } from "@/features/knowledge";
import { useT } from "@/i18n/client";
import { removeRouteAction } from "@/server/actions/settings/org";
import type { RoutingState } from "./useRoutingEditor";
import s from "./settings.module.css";

export function RouteDeleteDialog({ v, deleting, slug, demo }: { v: RoutingState; deleting: RuleRow; slug: string; demo?: boolean }) {
  const t = useT();
  const { setDeleting, pending, run, setOpen } = v;
  return (
    <div className={s.scrim} onClick={() => setDeleting(null)}>
      <div className={s.dialog} role="alertdialog" aria-modal="true" aria-labelledby="route-delete-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="route-delete-title" className={s.cardTitle}>{t("settingsOrg.deleteAsk", { name: deleting.type })}</h2>
        <p className={s.dialogText}>{t("settingsOrg.deleteText")}</p>
        <div className={s.dialogButtons}>
          <button type="button" className={s.soft} onClick={() => setDeleting(null)} data-testid="settings-routing-delete-no">{t("settingsOrg.cancel")}</button>
          <button type="button" className={s.dangerBtn} disabled={pending || demo} data-testid="settings-routing-delete-yes"
            onClick={() => run(() => removeRouteAction(slug, deleting.id), () => { setDeleting(null); setOpen(null); })}>{t("settingsOrg.deleteRoute")}</button>
        </div>
      </div>
    </div>
  );
}
