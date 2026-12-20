"use client";
import { useT } from "@/i18n/client";
import { startContextRunAction } from "@/server/actions/settings/setup-context";
import type { ContextPanelData } from "@/server/setup-context";
import { ContextConnected } from "./ContextConnected";
import { Refusal } from "./Refusal";
import { useContextAct } from "./useContextAct";
import s from "./Setup.module.css";
import c from "./ContextPanel.module.css";

export function ContextStart({ slug, data, demo, again }: { slug: string; data: ContextPanelData; demo?: boolean; again?: boolean }) {
  const t = useT();
  const { error, pending, run } = useContextAct();
  const connected = data.account === "connected";
  return (
    <>
      <ContextConnected data={data} />
      <p className={s.fieldHelp}>{t("settingsSetupContext.reads")}</p>
      {connected ? null : (
        <p className={c.notice} data-testid="setup-context-connect">
          {t("settingsSetupContext.connectFirst")} <a href={data.profileHref}>{t("settingsSetupContext.openProfile")}</a>
        </p>
      )}
      <Refusal error={error} />
      <div className={s.formFoot}>
        <span className={s.fieldHelp}>{t("settingsSetupContext.laterLine")}</span>
        <button type="button" className={c.primary} disabled={pending || demo || !connected} onClick={() => run(() => startContextRunAction(slug))} data-testid="setup-context-start">
          {pending ? t("settingsSetupContext.starting") : t(again ? "settingsSetupContext.startAgain" : "settingsSetupContext.start")}
        </button>
      </div>
    </>
  );
}
