"use client";
import { useT } from "@/i18n/client";
import s from "./Setup.module.css";

/** "Added so far": a long list scrolls inside its own box, so Back / Next stay near. */
export function Added({ children }: { children: React.ReactNode }) {
  const t = useT();
  return (
    <>
      <h3 className={s.subLabel}>{t("settingsSetup.addedSoFar")}</h3>
      <ul className={`${s.added} ${s.scrollBox}`} data-testid="setup-added">{children}</ul>
    </>
  );
}
