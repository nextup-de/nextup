"use client";
// The floor devices card: the people who can get a floor code, each with "new floor code".
import { DataTable, PersonFace, SectionCard, type Column } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import type { FloorDevicesState } from "./useFloorDevices";
import s from "./settings.module.css";
import styles from "./FloorDevices.module.css";

type MemberView = { id: string; name: string };

export function FloorMemberList({ v, members }: { v: FloorDevicesState; members: MemberView[] }) {
  const t = useT();
  const { pending, newFloorCode } = v;
  const memberColumns: Column<MemberView>[] = [
    {
      key: "person", header: t("floorDevices.colPerson"),
      render: (m) => (
        <span className={styles.person} data-testid={`floor-member-${m.id}`}>
          <PersonFace name={m.name} size="sm" />
          {m.name}
        </span>
      ),
    },
    {
      key: "actions", header: "", width: "160px",
      render: (m) => (
        <button className={s.soft} type="button" disabled={pending} onClick={() => newFloorCode(m)}>{t("floorDevices.newFloorCode")}</button>
      ),
    },
  ];
  return (
    <div data-testid="floor-devices-members">
      <SectionCard title={t("floorDevices.membersTitle")} hint={t("floorDevices.membersHint")}>
        {members.length === 0 ? <p className={s.empty}>{t("floorDevices.membersNone")}</p> : (
          <DataTable columns={memberColumns} rows={members} rowKey={(m) => m.id} empty={t("floorDevices.membersNone")} />
        )}
      </SectionCard>
    </div>
  );
}
