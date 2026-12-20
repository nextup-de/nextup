"use client";
// The floor devices card that shows a pairing or floor code once.
import { SecretOnce, SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import type { FloorDevicesState } from "./useFloorDevices";
import s from "./settings.module.css";

export function FloorSecretCard({ slug, secret, onDone }: { slug: string; secret: NonNullable<FloorDevicesState["secret"]>; onDone: () => void }) {
  const t = useT();
  return (
    <div role="status" data-testid="floor-devices-secret">
      <SectionCard title={t("floorDevices.shownOnceTitle")} hint={secret.kind === "pair" ? t("floorDevices.pairCodeIs", { label: secret.label }) : t("floorDevices.floorCodeIs", { name: secret.label })}>
        <SecretOnce value={secret.code} note={t("floorDevices.shownOnceHint")} copyLabel={t("floorDevices.copy")} copiedLabel={t("floorDevices.copied")} testId="floor-devices-secret-code" />
        {secret.kind === "pair" ? <p className={s.cardHint}>{t("floorDevices.pairCodeUntil", { path: `/${slug}/floor/pair` })}</p> : null}
        <div>
          <button className={s.save} type="button" onClick={onDone} data-testid="floor-devices-secret-done">{t("floorDevices.dismiss")}</button>
        </div>
      </SectionCard>
    </div>
  );
}
