"use client";
import { useT } from "@/i18n/client";
import type { ContextPanelData } from "@/server/setup-context";
import s from "./Setup.module.css";
import c from "./ContextPanel.module.css";

export function ContextConnected({ data }: { data: ContextPanelData }) {
  const t = useT();
  const yes = (on: boolean) => <span className={c.value} data-on={on || undefined}>{t(on ? "settingsSetupContext.on" : "settingsSetupContext.off")}</span>;
  const account = data.account === "connected" ? "settingsSetupContext.connected" : data.account === "renew" ? "settingsSetupContext.renew" : "settingsSetupContext.notConnected";
  return (
    <>
      <h3 className={s.subLabel}>{t("settingsSetupContext.connectedTitle")}</h3>
      <ul className={s.added} data-testid="setup-context-connected">
        <li className={c.row}><span>{t("settingsSetupContext.rowSource")}</span>{yes(data.sourceOn)}</li>
        <li className={c.row}>
          <span>{t("settingsSetupContext.rowAccount")}</span>
          <span className={c.value} data-on={data.account === "connected" || undefined}>{t(account)}</span>
        </li>
        <li className={c.row}><span>{t("settingsSetupContext.rowAi")}</span>{yes(data.aiOn)}</li>
      </ul>
    </>
  );
}
