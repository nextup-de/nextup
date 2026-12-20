"use client";
// The ··· menu of one person in the Members table: new code, seats, edit, second factor, export, pseudonymise,
// reactivate, deactivate / delete. Each item closes the menu before it acts.
import { memberPrivacyActions } from "@/features/privacy/member-menu";
import { useT } from "@/i18n/client";
import type { MemberRow } from "@/server/actions/members";
import { MemberIds } from "./MemberIds";
import type { MembersState } from "./useMembersView";
import s from "./settings.module.css";

type Props = { v: MembersState; m: MemberRow; slug: string; me: string; demo?: boolean };

/** Closes the row menu a button sits in. */
const closeMenu = (el: HTMLElement) => el.closest("details")?.removeAttribute("open");

export function MemberRowMenu({ v, m, slug, me, demo }: Props) {
  const t = useT();
  const privacy = memberPrivacyActions(m, me);
  return (
    <details className={s.rowMenu}>
      <summary aria-label={t("settings.memberMenu", { name: m.name })} data-testid={`settings-member-menu-${m.id}`}>···</summary>
      <div className={s.menuList}>
        {!privacy.deleteOnly && m.active ? (
          <form action={v.codeAction} onSubmit={(e) => closeMenu(e.currentTarget)}>
            <input type="hidden" name="slug" value={slug} />
            <button type="submit" name="userId" value={m.id} disabled={v.coding || demo}>
              {m.codeIssuedAt ? t("settings.newCode") : t("settings.issueCode")}
            </button>
          </form>
        ) : null}
        {!privacy.deleteOnly && m.active ? <button type="button" onClick={(e) => { closeMenu(e.currentTarget); v.setSeatsFor(m); }}>{t("settings.seatsMenu")}</button> : null}
        {m.pseudonymisedAt ? null : m.fromDirectory ? (
          <button type="button" disabled data-testid="member-edit-directory">{t("settings.memberEditFromDirectory")}</button>
        ) : (
          <button type="button" disabled={demo} onClick={(e) => { closeMenu(e.currentTarget); v.setEditing(m); }} data-testid="member-edit-open">{t("settings.memberEditMenu")}</button>
        )}
        {!privacy.deleteOnly && m.id !== me && m.role === "manager" && v.enrolled.includes(m.id) ? (
          <button type="button" disabled={v.resetting} onClick={(e) => { closeMenu(e.currentTarget); v.setAskingTotp(m); }}>{t("settings.totpReset")}</button>
        ) : null}
        {privacy.exportTo.length > 0 ? (
          <button type="button" disabled={demo} onClick={(e) => { closeMenu(e.currentTarget); v.setExporting(m); }} data-testid="member-export-open">{t("privacyPerson.menuExport")}</button>
        ) : null}
        {privacy.pseudonymise !== "hidden" ? (
          <button type="button" className={s.danger} disabled={demo || privacy.pseudonymise === "disabled-active"}
            title={privacy.pseudonymise === "disabled-active" ? t("privacyPerson.menuPseudonymiseActive", { name: m.name }) : undefined}
            onClick={(e) => { closeMenu(e.currentTarget); v.setPseudonymising(m); }} data-testid="member-pseudonymise-open">{t("privacyPerson.menuPseudonymise")}</button>
        ) : null}
        {!privacy.deleteOnly && !m.active && m.id !== me ? (
          <form action={v.removeAction} onSubmit={(e) => closeMenu(e.currentTarget)}>
            <MemberIds slug={slug} id={m.id} />
            <button type="submit" name="intent" value="reactivate" disabled={v.removing || demo} data-testid={`settings-member-reactivate-${m.id}`}>{t("settings.reactivate")}</button>
          </form>
        ) : null}
        {m.id !== me ? (
          <button type="button" className={s.danger} disabled={v.removing} onClick={(e) => { closeMenu(e.currentTarget); v.setAsking(m); }}>
            {m.active ? t("settings.deactivateMenu") : t("settings.deleteMenu")}
          </button>
        ) : null}
      </div>
    </details>
  );
}
