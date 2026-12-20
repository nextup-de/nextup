"use client";
// Asks before a person is deactivated (active) or deleted (inactive); with a warning when the directory would
// bring a deleted person back.
import { useT } from "@/i18n/client";
import type { MemberRow } from "@/server/actions/members";
import { MemberIds } from "./MemberIds";
import type { MembersState } from "./useMembersView";
import s from "./settings.module.css";

export function MemberRemoveDialog({ v, asking, slug, demo }: { v: MembersState; asking: MemberRow; slug: string; demo?: boolean }) {
  const t = useT();
  const { setAsking, removeAction, removing } = v;
  return (
    <div className={s.scrim} onClick={() => setAsking(null)}>
      <form action={(f) => { setAsking(null); removeAction(f); }} className={s.dialog} role="alertdialog" aria-modal="true" aria-labelledby="remove-title" onClick={(e) => e.stopPropagation()}>
        <MemberIds slug={slug} id={asking.id} />
        <input type="hidden" name="intent" value={asking.active ? "deactivate" : "delete"} />
        <h2 id="remove-title" className={s.cardTitle}>{t(asking.active ? "settings.deactivateAsk" : "settings.deleteAsk", { name: asking.name })}</h2>
        <p className={s.dialogText}>{asking.active ? t("settings.deactivateText") : t("settings.deleteText")}</p>
        {!asking.active && asking.fromDirectory && !asking.pseudonymisedAt ? <p className={s.dialogText} data-testid="member-delete-sync-warning"><strong>{t("settings.deleteSyncWarning")}</strong></p> : null}
        <div className={s.dialogButtons}>
          <button type="button" className={s.soft} onClick={() => setAsking(null)}>{t("settings.cancel")}</button>
          <button type="submit" className={s.dangerBtn} disabled={removing || demo}>
            {t("settings.confirm", { action: t(asking.active ? "settings.deactivate" : "settings.delete").toLowerCase() })}
          </button>
        </div>
      </form>
    </div>
  );
}
