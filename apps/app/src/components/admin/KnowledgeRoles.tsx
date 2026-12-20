// The role tree on /admin/knowledge: each role under its unit, who holds it, what it decides. Props in, JSX out.
import type { CSSProperties } from "react";
import type { RoleNode } from "@/features/knowledge";
import { DeptChip, PersonFace, SectionCard } from "@/components/ui/elements";
import { getT } from "@/i18n/server";
import { SearchTable } from "./SearchTable";
import c from "@/app/admin/people/console.module.css";

/** Names in a cell before "+12 more": a role held by half the plant must not fill the page. */
export const NAMES_IN_CELL = 3;

export async function KnowledgeRoles({ tree, roleCount, holderCount }: { tree: RoleNode[]; roleCount: number; holderCount: number }) {
  const t = await getT();
  const none = t("adminConsole.none");
  const more = (n: number) => t("adminConsole.moreNames", { n });
  return (
    <SectionCard title={t("adminPrivacy.kRoles")} hint={`${t("adminPrivacy.kRolesMeta", { roles: roleCount, holders: holderCount })} - ${t("adminPrivacy.kRolesLead")}`} name="roles">
      <SearchTable
        rows={tree}
        rowKey={(n) => n.role.id}
        searchText={(n) => [n.role.title, n.unit, ...n.holders, ...n.role.decides, ...n.role.skills].filter(Boolean).join(" ")}
        empty={none}
        columns={[
          {
            key: "role",
            header: t("adminPrivacy.colRole"),
            width: "minmax(0, 1.5fr)",
            render: (n) => <span className={c.indent} style={{ "--depth": n.depth } as CSSProperties}>{n.role.title || <em>{t("adminPrivacy.kStandIn")}</em>}</span>,
          },
          { key: "unit", header: t("adminPrivacy.colUnit"), render: (n) => (n.unit ? <DeptChip name={n.unit} /> : none) },
          {
            key: "held",
            header: t("adminPrivacy.colHeldBy"),
            width: "minmax(0, 1.3fr)",
            render: (n) => (
              <span className={c.whoNames} title={n.holders.length > NAMES_IN_CELL ? n.holders.join(", ") : undefined}>
                {n.holders.slice(0, NAMES_IN_CELL).map((h) => (
                  <span key={h} className={c.whoName}><PersonFace name={h} size="sm" />{h}</span>
                ))}
                {n.holders.length > NAMES_IN_CELL ? <span className={c.sub}>{more(n.holders.length - NAMES_IN_CELL)}</span> : null}
              </span>
            ),
          },
          {
            key: "decides",
            header: t("adminPrivacy.colDecides"),
            width: "minmax(0, 1.5fr)",
            render: (n) => (
              <span className={c.sub}>
                {[
                  n.role.decides.join(", "),
                  n.role.spendLimitEur !== null ? "€" + n.role.spendLimitEur : "",
                  n.role.skills.join(", "),
                ].filter(Boolean).join(" · ") || none}
              </span>
            ),
          },
        ]}
      />
    </SectionCard>
  );
}
