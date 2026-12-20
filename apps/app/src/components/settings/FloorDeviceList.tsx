"use client";
// The floor devices card: every shared device with its areas, pairing and last use, a new pairing code, remove.
import { DataTable, SectionCard, type Column } from "@/components/ui/elements";
import { useFormat, useT } from "@/i18n/client";
import type { DeviceView } from "./FloorDevices";
import type { FloorDevicesState } from "./useFloorDevices";
import s from "./settings.module.css";
import styles from "./FloorDevices.module.css";

export function FloorDeviceList({ v, devices }: { v: FloorDevicesState; devices: DeviceView[] }) {
  const t = useT();
  const format = useFormat();
  const { pending, newPairCode, setRemoving } = v;
  const deviceColumns: Column<DeviceView>[] = [
    {
      key: "device", header: t("floorDevices.colDevice"), width: "minmax(0, 1.4fr)",
      render: (d) => <strong data-testid={`floor-device-${d.id}`}>{d.label}</strong>,
    },
    { key: "areas", header: t("floorDevices.colAreas"), render: (d) => (d.areaNames.length === 0 ? t("floorDevices.allAreas") : d.areaNames.join(", ")) },
    { key: "paired", header: t("floorDevices.colPaired"), render: (d) => (d.pairedAt ? t("floorDevices.pairedAt", { date: format.date(d.pairedAt, "dateTime") }) : t("floorDevices.notPaired")) },
    { key: "used", header: t("floorDevices.colLastUsed"), render: (d) => (d.lastUsedAt ? t("floorDevices.lastUsed", { date: format.date(d.lastUsedAt, "dateTime") }) : t("floorDevices.neverUsed")) },
    {
      key: "actions", header: "", width: "230px",
      render: (d) => (
        <span className={styles.buttons}>
          <button className={s.soft} type="button" disabled={pending} onClick={() => newPairCode(d)}>{t("floorDevices.newPairCode")}</button>
          <button className={s.ghostDanger} type="button" disabled={pending} onClick={() => setRemoving(d)}>{t("floorDevices.remove")}</button>
        </span>
      ),
    },
  ];
  return (
    <div data-testid="floor-devices-list">
      <SectionCard title={t("floorDevices.devicesTitle")}>
        {devices.length === 0 ? <p className={s.empty}>{t("floorDevices.devicesNone")}</p> : (
          <DataTable columns={deviceColumns} rows={devices} rowKey={(d) => d.id} empty={t("floorDevices.devicesNone")} />
        )}
      </SectionCard>
    </div>
  );
}
