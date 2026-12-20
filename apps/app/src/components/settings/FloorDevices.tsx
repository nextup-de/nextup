"use client";
// /settings/areas/devices: shared devices and floor codes (FLR-D1). A code is shown once in the box at the top.
// State lives in useFloorDevices; the cards and the add drawer are the Floor* files next to this one.
import { Banner, ConfirmDialog } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import { FloorDeviceDrawer } from "./FloorDeviceDrawer";
import { FloorDeviceList } from "./FloorDeviceList";
import { FloorMemberList } from "./FloorMemberList";
import { FloorSecretCard } from "./FloorSecretCard";
import { SettingsHead } from "./SettingsParts";
import { useFloorDevices } from "./useFloorDevices";
import s from "./settings.module.css";

export type DeviceView = { id: string; label: string; areaNames: string[]; pairedAt: string | null; lastUsedAt: string | null };
type MemberView = { id: string; name: string };
type AreaView = { id: string; name: string };
export type FloorDevicesProps = { slug: string; devices: DeviceView[]; members: MemberView[]; areas: AreaView[] };

export function FloorDevices({ slug, devices, members, areas }: FloorDevicesProps) {
  const t = useT();
  const v = useFloorDevices(slug);
  const { secret, setSecret, error, setAdding, adding, removing, setRemoving, remove } = v;

  return (
    <div className={s.page}>
      <div className={s.headRow}>
        <SettingsHead title={t("floorDevices.title")} lede={t("floorDevices.hint")} />
        <button className={s.save} type="button" data-testid="floor-device-add" onClick={() => setAdding(true)}>{t("floorDevices.addDevice")}</button>
      </div>
      {error ? <div data-testid="floor-devices-error"><Banner tone="error">{t(error)}</Banner></div> : null}
      {secret ? <FloorSecretCard slug={slug} secret={secret} onDone={() => setSecret(null)} /> : null}

      <FloorDeviceList v={v} devices={devices} />

      <FloorMemberList v={v} members={members} />

      {adding ? <FloorDeviceDrawer v={v} areas={areas} /> : null}

      {removing ? (
        <ConfirmDialog
          title={t("floorDevices.remove")}
          text={t("floorDevices.removeAsk")}
          confirmLabel={t("floorDevices.remove")}
          cancelLabel={t("floorDevices.cancel")}
          danger
          testId="floor-device-remove-dialog"
          onCancel={() => setRemoving(null)}
          onConfirm={() => remove(removing)}
        />
      ) : null}
    </div>
  );
}
