"use client";
// The drawer to add or edit a route: type, keywords, owner (with a warning when its seat is vacant), deputy,
// buddy and wait; field errors sit under their field.
import type { ReactNode } from "react";
import Link from "next/link";
import type { Knowledge } from "@/features/knowledge";
import { seatLine } from "@/features/settings/routing-view";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import { KeywordInput } from "./KeywordInput";
import type { RoutingState } from "./useRoutingEditor";
import s from "./settings.module.css";
import { SettingsDialog } from "./SettingsDialog";

/** The errors drawn under their own field; any other stands at the end of the form. */
const FIELD_ERRORS: MessageKey[] = ["settingsOrg.errRouteType", "settingsOrg.errKeywords", "settingsOrg.errRouteNoOwner"];

type FieldProps = { as?: "label" | "div"; label: string; error?: string; help?: string; children: ReactNode };
/** A field with its label above, and under it what is wrong or what it is for. */
function Field({ as: Box = "label", label, error, help, children }: FieldProps) {
  return (
    <Box className={s.field}>
      <span className={s.label}>{label}</span>
      {children}
      {error ? <span className={s.fieldError}>{error}</span> : null}
      {help ? <span className={s.help}>{help}</span> : null}
    </Box>
  );
}

function DrawerFoot({ v, editing, demo }: { v: RoutingState; editing: Exclude<RoutingState["open"], "new">; demo?: boolean }) {
  const t = useT();
  return (
    <div className={s.drawerFoot} data-bottom-bar="">
      {editing ? <span className={s.mute}>{t("settingsOrg.keyLine", { key: editing.key })}</span> : <span />}
      <span className={s.dialogButtons}>
        {editing ? (
          <button type="button" className={s.ghostDanger} onClick={() => v.setDeleting(editing)} data-testid="settings-routing-drawer-delete">{t("settingsOrg.deleteRoute")}</button>
        ) : null}
        <button type="button" className={s.soft} onClick={() => v.setOpen(null)}>{t("settingsOrg.cancel")}</button>
        <button type="submit" className={s.save} disabled={v.pending || demo}
          data-testid={editing ? `settings-routing-save-${editing.key}` : "settings-routing-add"}>{t("settingsOrg.save")}</button>
      </span>
    </div>
  );
}

export function RouteDrawer({ v, slug, knowledge: k, demo }: { v: RoutingState; slug: string; knowledge: Knowledge; demo?: boolean }) {
  const t = useT();
  const { open, setOpen, submit, owner, setOwner, role, roleLabel, error } = v;
  const roleOptions = (empty: string) => (
    <>
      <option value="">{empty}</option>
      {k.roles.map((x) => <option key={x.id} value={x.id}>{roleLabel(x)}{seatLine(k, x.id) ? "" : ` · ${t("settingsOrg.vacant")}`}</option>)}
    </>
  );
  const editing = open && open !== "new" ? open : null;
  const ownerRole = role(owner);
  const fieldErr = (key: MessageKey) => (error === key ? t(key) : undefined);
  return (
    <SettingsDialog as="form" drawer onClose={() => setOpen(null)} key={editing?.id ?? "new"} aria-labelledby="route-drawer-title" onSubmit={submit}
      data-testid={editing ? `settings-routing-drawer-${editing.key}` : "settings-routing-new"}>
      <div className={s.drawerHead}>
        <h2 id="route-drawer-title" className={s.drawerTitle}>{editing ? editing.type : t("settingsOrg.newRoute")}</h2>
        <button type="button" className={s.close} aria-label={t("settingsOrg.close")} onClick={() => setOpen(null)}>×</button>
      </div>
      <div className={s.drawerBody}>
        <Field label={t("settingsOrg.routeType")} error={fieldErr("settingsOrg.errRouteType")}>
          <input className={s.input} name="type" defaultValue={editing?.type ?? ""} required maxLength={120} autoFocus
            aria-invalid={error === "settingsOrg.errRouteType" || undefined} data-testid="settings-routing-type" />
        </Field>
        <Field as="div" label={t("settingsOrg.keywords")} error={fieldErr("settingsOrg.errKeywords")} help={t("settingsOrg.keywordsHelp")}>
          <KeywordInput initial={editing?.keywords ?? []} invalid={error === "settingsOrg.errKeywords"} />
        </Field>
        <Field label={t("settingsOrg.routeOwner")} error={fieldErr("settingsOrg.errRouteNoOwner")}>
          <select className={s.input} name="owner" value={owner} onChange={(e) => setOwner(e.target.value)}
            aria-invalid={error === "settingsOrg.errRouteNoOwner" || undefined} data-testid="settings-routing-owner">
            {roleOptions(t("settingsOrg.pickRole"))}
          </select>
        </Field>
        {ownerRole && !seatLine(k, ownerRole.id) ? (
          <div className={s.warn} role="note">
            {t("settingsOrg.vacantWarn", { role: ownerRole.title })}
            <Link href={`/${slug}/settings/org`}>{t("settingsOrg.linkInOrg")}</Link>
          </div>
        ) : null}
        <Field label={t("settingsOrg.routeDeputy")} help={t("settingsOrg.deputyHelp")}>
          <select className={s.input} name="deputy" defaultValue={editing?.deputyRoleId ?? ""} data-testid="settings-routing-deputy">
            {roleOptions(t("settingsOrg.routeNone"))}
          </select>
        </Field>
        <Field label={t("settingsOrg.routeBuddy")} help={t("settingsOrg.buddyHelp")}>
          <select className={s.input} name="buddy" defaultValue={editing?.buddyRoleId ?? ""} data-testid="settings-routing-buddy">
            {roleOptions(t("settingsOrg.routeNone"))}
          </select>
        </Field>
        <Field label={t("settingsOrg.routeWait")} help={t("settingsOrg.waitHelp")}>
          <input className={s.input} data-size="money" name="wait" defaultValue={editing?.wait ?? ""} data-testid="settings-routing-wait" />
        </Field>
        {error && !FIELD_ERRORS.includes(error) ? <p className={s.fieldError} role="alert" data-testid="settings-routing-error">{t(error)}</p> : null}
      </div>
      <DrawerFoot v={v} editing={editing} demo={demo} />
    </SettingsDialog>
  );
}
