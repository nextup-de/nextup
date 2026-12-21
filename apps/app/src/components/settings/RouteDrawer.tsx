"use client";
// The drawer to add or edit a route: type, keywords, owner (with a warning when its seat is vacant), deputy,
// buddy and wait; field errors sit under their field.
import Link from "next/link";
import type { Knowledge } from "@/features/knowledge";
import { seatLine } from "@/features/settings/routing-view";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import { KeywordInput } from "./KeywordInput";
import type { RoutingState } from "./useRoutingEditor";
import s from "./settings.module.css";

export function RouteDrawer({ v, slug, knowledge: k, demo }: { v: RoutingState; slug: string; knowledge: Knowledge; demo?: boolean }) {
  const t = useT();
  const { open, setOpen, submit, owner, setOwner, role, roleLabel, error, setDeleting, pending } = v;
  const roleOptions = (empty: string) => (
    <>
      <option value="">{empty}</option>
      {k.roles.map((x) => <option key={x.id} value={x.id}>{roleLabel(x)}{seatLine(k, x.id) ? "" : ` · ${t("settingsOrg.vacant")}`}</option>)}
    </>
  );
  const editing = open && open !== "new" ? open : null;
  const ownerRole = role(owner);
  const fieldErr = (key: MessageKey) => (error === key ? t(key) : undefined);
  const otherError = error && !(["settingsOrg.errRouteType", "settingsOrg.errKeywords", "settingsOrg.errRouteNoOwner"] as MessageKey[]).includes(error);
  return (
    <div className={s.scrim} onClick={() => setOpen(null)}>
      <form key={editing?.id ?? "new"} className={s.drawer} role="dialog" aria-modal="true" aria-labelledby="route-drawer-title"
        onClick={(e) => e.stopPropagation()} onSubmit={submit} data-testid={editing ? `settings-routing-drawer-${editing.key}` : "settings-routing-new"}>
        <div className={s.drawerHead}>
          <h2 id="route-drawer-title" className={s.drawerTitle}>{editing ? editing.type : t("settingsOrg.newRoute")}</h2>
          <button type="button" className={s.close} aria-label={t("settingsOrg.close")} onClick={() => setOpen(null)}>×</button>
        </div>
        <div className={s.drawerBody}>
          <label className={s.field}>
            <span className={s.label}>{t("settingsOrg.routeType")}</span>
            <input className={s.input} name="type" defaultValue={editing?.type ?? ""} required maxLength={120} autoFocus
              aria-invalid={Boolean(fieldErr("settingsOrg.errRouteType")) || undefined} data-testid="settings-routing-type" />
            {fieldErr("settingsOrg.errRouteType") ? <span className={s.fieldError}>{fieldErr("settingsOrg.errRouteType")}</span> : null}
          </label>
          <div className={s.field}>
            <span className={s.label}>{t("settingsOrg.keywords")}</span>
            <KeywordInput initial={editing?.keywords ?? []} invalid={Boolean(fieldErr("settingsOrg.errKeywords"))} />
            {fieldErr("settingsOrg.errKeywords") ? <span className={s.fieldError}>{fieldErr("settingsOrg.errKeywords")}</span> : null}
            <span className={s.help}>{t("settingsOrg.keywordsHelp")}</span>
          </div>
          <label className={s.field}>
            <span className={s.label}>{t("settingsOrg.routeOwner")}</span>
            <select className={s.input} name="owner" value={owner} onChange={(e) => setOwner(e.target.value)}
              aria-invalid={Boolean(fieldErr("settingsOrg.errRouteNoOwner")) || undefined} data-testid="settings-routing-owner">
              {roleOptions(t("settingsOrg.pickRole"))}
            </select>
            {fieldErr("settingsOrg.errRouteNoOwner") ? <span className={s.fieldError}>{fieldErr("settingsOrg.errRouteNoOwner")}</span> : null}
          </label>
          {ownerRole && !seatLine(k, ownerRole.id) ? (
            <div className={s.warn} role="note">
              {t("settingsOrg.vacantWarn", { role: ownerRole.title })}
              <Link href={`/${slug}/settings/org`}>{t("settingsOrg.linkInOrg")}</Link>
            </div>
          ) : null}
          <label className={s.field}>
            <span className={s.label}>{t("settingsOrg.routeDeputy")}</span>
            <select className={s.input} name="deputy" defaultValue={editing?.deputyRoleId ?? ""} data-testid="settings-routing-deputy">{roleOptions(t("settingsOrg.routeNone"))}</select>
            <span className={s.help}>{t("settingsOrg.deputyHelp")}</span>
          </label>
          <label className={s.field}>
            <span className={s.label}>{t("settingsOrg.routeBuddy")}</span>
            <select className={s.input} name="buddy" defaultValue={editing?.buddyRoleId ?? ""} data-testid="settings-routing-buddy">{roleOptions(t("settingsOrg.routeNone"))}</select>
            <span className={s.help}>{t("settingsOrg.buddyHelp")}</span>
          </label>
          <label className={s.field}>
            <span className={s.label}>{t("settingsOrg.routeWait")}</span>
            <input className={s.input} data-size="money" name="wait" defaultValue={editing?.wait ?? ""} data-testid="settings-routing-wait" />
            <span className={s.help}>{t("settingsOrg.waitHelp")}</span>
          </label>
          {otherError && error ? <p className={s.fieldError} role="alert" data-testid="settings-routing-error">{t(error)}</p> : null}
        </div>
        <div className={s.drawerFoot} data-bottom-bar="">
          {editing ? <span className={s.mute}>{t("settingsOrg.keyLine", { key: editing.key })}</span> : <span />}
          <span className={s.dialogButtons}>
            {editing ? <button type="button" className={s.ghostDanger} onClick={() => setDeleting(editing)} data-testid="settings-routing-drawer-delete">{t("settingsOrg.deleteRoute")}</button> : null}
            <button type="button" className={s.soft} onClick={() => setOpen(null)}>{t("settingsOrg.cancel")}</button>
            <button type="submit" className={s.save} disabled={pending || demo} data-testid={editing ? `settings-routing-save-${editing.key}` : "settings-routing-add"}>{t("settingsOrg.save")}</button>
          </span>
        </div>
      </form>
    </div>
  );
}
