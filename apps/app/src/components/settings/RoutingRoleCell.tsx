"use client";
// One role cell of the routing table: the role, its unit and who holds its seat, or "vacant"; a dash when no
// role is set, with `empty` under it.
import { holdersOfRole, type Knowledge } from "@/features/knowledge";
import { seatLine } from "@/features/settings/routing-view";
import { useT } from "@/i18n/client";
import { DeptChip, PersonFace } from "@/components/ui/elements";
import type { RoutingState } from "./useRoutingEditor";
import s from "./settings.module.css";
import r from "./RoutingEditor.module.css";

type Props = { v: RoutingState; knowledge: Knowledge; id: string | null; empty: string };

export function RoutingRoleCell({ v, knowledge: k, id, empty }: Props) {
  const t = useT();
  const x = v.role(id);
  if (!x) return <span className={s.mute}>–{empty ? <><br />{empty}</> : null}</span>;
  const line = seatLine(k, x.id);
  const dept = v.unitName.get(x.orgUnitId);
  const holder = holdersOfRole(k, x.id).find((h) => h.userId !== null && h.name.trim() !== "");
  return (
    <>
      <span className={r.cellMain}>{x.title}</span>
      {dept ? <span className={r.cellChip}><DeptChip name={dept} /></span> : null}
      {line ? <span className={r.cellSub}>{holder ? <PersonFace name={holder.name} size="sm" /> : null}{line}</span> : <span className={s.vacant}>{t("settingsOrg.vacant")}</span>}
    </>
  );
}
