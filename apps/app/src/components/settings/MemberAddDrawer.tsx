"use client";
// The drawer to add a person (a login code comes back once) or invite them by mail.
import { ROLES } from "@/config/roles";
import { useT } from "@/i18n/client";
import type { MembersState } from "./useMembersView";
import s from "./settings.module.css";

export function MemberAddDrawer({ v, slug, demo }: { v: MembersState; slug: string; demo?: boolean }) {
  const t = useT();
  const { adding, setAdding, codeAction, coded, coding } = v;
  if (!adding) return null;
  return (
    <div className={s.scrim} onClick={() => setAdding(null)}>
      <form action={codeAction} className={s.drawer} role="dialog" aria-modal="true" aria-labelledby="member-drawer-title" onClick={(e) => e.stopPropagation()} data-testid="settings-members-drawer">
        <input type="hidden" name="slug" value={slug} />
        <div className={s.drawerHead}>
          <h2 id="member-drawer-title" className={s.drawerTitle}>{adding === "invite" ? t("settings.invitePerson") : t("settings.addPerson")}</h2>
          <button type="button" className={s.close} aria-label={t("settings.close")} onClick={() => setAdding(null)}>×</button>
        </div>
        <div className={s.drawerBody}>
          <label className={s.field}><span className={s.label}>{t("settings.name")}</span>
            <input className={s.input} name="name" required autoComplete="off" autoFocus /></label>
          <label className={s.field}><span className={s.label}>{t("settings.workEmail")}</span>
            <input className={s.input} name="email" type="email" required autoComplete="off" /></label>
          <label className={s.field}><span className={s.label}>{t("settings.department")}</span>
            <input className={s.input} name="dept" autoComplete="off" /></label>
          <label className={s.field}><span className={s.label}>{t("settings.role")}</span>
            <select className={s.input} name="role" defaultValue="member">
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select></label>
          {coded.problems?.map((p) => <p key={p} className={s.fieldError} role="alert">{p}</p>)}
        </div>
        <div className={s.drawerFoot} data-bottom-bar="">
          <span className={s.mute}>{adding === "invite" ? t("settings.inviteNote") : t("settings.addNote")}</span>
          <span className={s.dialogButtons}>
            <button type="button" className={s.soft} onClick={() => setAdding(null)}>{t("settings.cancel")}</button>
            <button type="submit" className={s.save} name="intent" value={adding} disabled={coding || demo}>
              {adding === "invite" ? t("settings.invite") : t("settings.addAndIssue")}
            </button>
          </span>
        </div>
      </form>
    </div>
  );
}
