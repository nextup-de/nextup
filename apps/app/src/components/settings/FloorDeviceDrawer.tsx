"use client";
// The drawer to add a shared device: its label and the areas it may raise in (none: all).
import { EditDrawer } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import type { FloorDevicesState } from "./useFloorDevices";
import s from "./settings.module.css";
import styles from "./FloorDevices.module.css";

export function FloorDeviceDrawer({ v, areas }: { v: FloorDevicesState; areas: { id: string; name: string }[] }) {
  const t = useT();
  const { closeAdd, pending, label, setLabel, picked, setPicked, error, create } = v;
  return (
    <EditDrawer
      title={t("floorDevices.addDevice")}
      closeLabel={t("floorDevices.close")}
      onClose={closeAdd}
      testId="floor-device-drawer"
      foot={
        <>
          <button className={s.soft} type="button" onClick={closeAdd}>{t("floorDevices.cancel")}</button>
          <button className={s.save} type="submit" form="floor-device-form" disabled={pending || label.trim() === ""} data-testid="floor-device-create">
            {t("floorDevices.create")}
          </button>
        </>
      }
    >
      <form
        id="floor-device-form"
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <div className={s.field}>
          <label className={s.label} htmlFor="floor-device-label">{t("floorDevices.deviceLabel")}</label>
          <input id="floor-device-label" className={s.input} value={label} maxLength={60} placeholder={t("floorDevices.deviceLabelHint")} onChange={(e) => setLabel(e.target.value)} data-testid="floor-device-label" autoFocus />
        </div>
        <fieldset className={styles.areas}>
          <legend className={s.label}>{t("floorDevices.deviceAreas")}</legend>
          {areas.map((a) => (
            <label key={a.id} className={styles.check}>
              <input type="checkbox" checked={picked.includes(a.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, a.id] : picked.filter((x) => x !== a.id))} /> {a.name}
            </label>
          ))}
          <span className={s.help}>{t("floorDevices.allAreas")}</span>
        </fieldset>
        {error ? <p className={s.fieldError} role="alert">{t(error)}</p> : null}
      </form>
    </EditDrawer>
  );
}
