"use client";
// The go-live page's header: the title, the stage line (not in a demo company) and the switch.
import type { ReactNode } from "react";
import { useFormat, useT } from "@/i18n/client";
import type { GoLiveState } from "./useGoLive";
import s from "./settings.module.css";
import styles from "./GoLive.module.css";

type Props = { v: GoLiveState; company: string; stage: string; since: string; action: ReactNode };

export function GoLiveHead({ v, company, stage, since, action }: Props) {
  const t = useT();
  const f = useFormat();
  return (
    <header className={`${s.head} ${styles.headRow}`} data-testid="page-header">
      <div className={styles.titleBox}>
        <h1 className={s.title}>{t("settingsGoLive.title")}</h1>
        {v.view.kind === "stage" ? <p className={s.lede}>{t("settingsGoLive.lead", { company, stage: v.stageName(stage), date: f.date(since, "day") })}</p> : null}
      </div>
      {action}
    </header>
  );
}
