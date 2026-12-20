"use client";
// One route in the routing table: type and keywords, owner, deputy, buddy, the review choice (with approvals),
// the wait, and the ··· menu (edit, move, delete).
import type { ApprovalConfig } from "@/features/approvals/types";
import type { Knowledge, RuleRow } from "@/features/knowledge";
import { useT } from "@/i18n/client";
import { moveRouteAction } from "@/server/actions/settings/org";
import { REVIEW_FORM } from "./routingForm";
import { RoutingRoleCell } from "./RoutingRoleCell";
import type { RoutingState } from "./useRoutingEditor";
import s from "./settings.module.css";
import r from "./RoutingEditor.module.css";

type Props = { v: RoutingState; slug: string; knowledge: Knowledge; rule: RuleRow; i: number; approvals?: ApprovalConfig; demo?: boolean };

/** Closes the row menu a button sits in. */
const closeMenu = (el: HTMLElement) => el.closest("details")?.removeAttribute("open");

export function RoutingRow({ v, slug, knowledge: k, rule, i, approvals, demo }: Props) {
  const t = useT();
  const { openDrawer, pending, run, rules, setDeleting } = v;
  return (
    <div className={r.tr} role="row" data-review={approvals ? "" : undefined} data-testid={`settings-routing-row-${rule.key}`}>
      <div role="cell" className={r.typeCell}>
        <button type="button" className={r.typeName} onClick={() => openDrawer(rule)}>{rule.type}</button>
        <span className={r.kw}>
          {rule.keywords.slice(0, 3).map((w) => <span key={w}>{w}</span>)}
          {rule.keywords.length > 3 ? <em>+{rule.keywords.length - 3}</em> : null}
        </span>
      </div>
      <div role="cell" className={r.cell} data-label={t("settingsOrg.colOwner")}><RoutingRoleCell v={v} knowledge={k} id={rule.ownerRoleId} empty="" /></div>
      <div role="cell" className={r.cell} data-label={t("settingsOrg.colDeputy")}><RoutingRoleCell v={v} knowledge={k} id={rule.deputyRoleId} empty={t("settingsOrg.managerChain")} /></div>
      <div role="cell" className={r.cell} data-label={t("settingsOrg.colBuddy")}><RoutingRoleCell v={v} knowledge={k} id={rule.buddyRoleId} empty="" /></div>
      {approvals ? (
        <div role="cell" className={r.cell} data-label={t("approvals.routeReview")}>
          <select className={s.input} form={REVIEW_FORM} name={`review.${rule.key}`} defaultValue={approvals.review.routes[rule.key] ?? "company"} disabled={demo}
            aria-label={`${t("approvals.routeReview")}: ${rule.type}`} data-testid={`settings-routing-review-${rule.key}`}>
            <option value="company">{t("approvals.routeReviewCompany")}</option>
            <option value="always">{t("approvals.routeReviewAlways")}</option>
            <option value="never">{t("approvals.routeReviewNever")}</option>
          </select>
        </div>
      ) : null}
      <div role="cell" className={r.wait} data-label={t("settingsOrg.colWait")}>{rule.wait || "–"}</div>
      <details className={s.rowMenu}>
        <summary aria-label={t("settingsOrg.routeMenu", { name: rule.type })} data-testid={`settings-routing-menu-${rule.key}`}>···</summary>
        <div className={s.menuList}>
          <button type="button" onClick={(e) => { closeMenu(e.currentTarget); openDrawer(rule); }}>{t("settingsOrg.edit")}</button>
          <button type="button" disabled={pending || i === 0} data-testid={`settings-routing-up-${rule.key}`}
            onClick={(e) => { closeMenu(e.currentTarget); run(() => moveRouteAction(slug, rule.id, "up")); }}>{t("settingsOrg.moveUp")}</button>
          <button type="button" disabled={pending || i === rules.length - 1} data-testid={`settings-routing-down-${rule.key}`}
            onClick={(e) => { closeMenu(e.currentTarget); run(() => moveRouteAction(slug, rule.id, "down")); }}>{t("settingsOrg.moveDown")}</button>
          <button type="button" className={s.danger} data-testid={`settings-routing-remove-${rule.key}`}
            onClick={(e) => { closeMenu(e.currentTarget); setDeleting(rule); }}>{t("settingsOrg.delete")}</button>
        </div>
      </details>
    </div>
  );
}
