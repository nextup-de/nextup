"use client";
// The routing table: one row per request type with its owner, deputy and buddy role and the wait.
// A test box shows which row the keywords would propose. A drawer adds or edits a route; the row
// menu moves or deletes it. Every change calls an action from src/server/actions/settings/org.ts.
// State lives in useRoutingEditor; the review card, test box, rows, drawer and dialog are the Rout* files here.
import Link from "next/link";
import type { ApprovalConfig } from "@/features/approvals/types";
import type { Knowledge } from "@/features/knowledge";
import { routingSummary } from "@/features/settings/routing-view";
import { useT } from "@/i18n/client";
import { RouteDeleteDialog } from "./RouteDeleteDialog";
import { RouteDrawer } from "./RouteDrawer";
import { RoutingProbe } from "./RoutingProbe";
import { RoutingReviewForm } from "./RoutingReviewForm";
import { RoutingRow } from "./RoutingRow";
import { SettingsHead } from "./SettingsParts";
import { useRoutingEditor } from "./useRoutingEditor";
import s from "./settings.module.css";
import r from "./RoutingEditor.module.css";

// The setup's routes step imports the keyword chips from here.
export { KeywordInput } from "./KeywordInput";

/** `approvals`: the company's review settings (plan GAT); without it the triage role and the review column are not shown. */
type Props = { slug: string; knowledge: Knowledge; demo?: boolean; showHead?: boolean; approvals?: ApprovalConfig };

export function RoutingEditor({ slug, knowledge: k, demo, showHead = true, approvals }: Props) {
  const t = useT();
  const v = useRoutingEditor({ slug, knowledge: k });
  const { error, open, deleting, rules, openDrawer } = v;
  const sum = routingSummary(k);
  const addButton = <button type="button" className={s.save} onClick={() => openDrawer("new")} data-testid="settings-routing-open-new">{t("settingsOrg.addRoute")}</button>;

  return (
    <div className={s.page} data-testid="settings-routing">
      {showHead ? (
        <div className={s.headRow}>
          <SettingsHead title={t("settingsOrg.routingTitle")} lede={t("settingsOrg.routeSummary", { routes: String(sum.routes), vacant: String(sum.vacantOwners), noDeputy: String(sum.noDeputy) })} />
          {addButton}
        </div>
      ) : <div className={r.inlineAdd}>{addButton}</div>}
      {demo ? <p className={s.cardHint} data-testid="settings-demo-note">{t("settingsCompany.demoData")}</p> : null}
      {error && !open ? <p className={s.fieldError} role="alert" data-testid="settings-routing-error">{t(error)}</p> : null}

      {approvals ? <RoutingReviewForm v={v} slug={slug} knowledge={k} approvals={approvals} demo={demo} /> : null}

      <RoutingProbe v={v} knowledge={k} />

      {rules.length === 0 ? (
        <section className={`${s.card} ${r.empty}`}>
          <h2 className={s.cardTitle}>{t("settingsOrg.routeEmptyTitle")}</h2>
          <p className={s.cardHint}>{t("settingsOrg.routeEmptyText")}</p>
          {k.roles.length ? null : <Link className={s.soft} href={`/${slug}/settings/org`}>{t("settingsOrg.addRolesInOrg")}</Link>}
        </section>
      ) : (
        <section className={`${s.card} ${r.tableCard}`}>
          <div className={r.table} role="table" aria-label={t("settingsOrg.routingTitle")}>
            <div className={`${r.tr} ${r.th}`} role="row" data-review={approvals ? "" : undefined}>
              <span role="columnheader">{t("settingsOrg.colType")}</span>
              <span role="columnheader">{t("settingsOrg.colOwner")}</span>
              <span role="columnheader">{t("settingsOrg.colDeputy")}</span>
              <span role="columnheader">{t("settingsOrg.colBuddy")}</span>
              {approvals ? <span role="columnheader">{t("approvals.routeReview")}</span> : null}
              <span role="columnheader">{t("settingsOrg.colWait")}</span>
              <span />
            </div>
            {rules.map((rule, i) => (
              <RoutingRow key={`${rule.id}:${rule.sort}`} v={v} slug={slug} knowledge={k} rule={rule} i={i} approvals={approvals} demo={demo} />
            ))}
          </div>
        </section>
      )}
      {rules.length ? <p className={r.foot}>{t("settingsOrg.routeFoot")}</p> : null}

      {open ? <RouteDrawer v={v} slug={slug} knowledge={k} demo={demo} /> : null}
      {/* After the drawer: both sit on the same scrim (z 60), so the later one is on top and "Delete route" in the drawer can be answered. */}
      {deleting ? <RouteDeleteDialog v={v} deleting={deleting} slug={slug} demo={demo} /> : null}
    </div>
  );
}
