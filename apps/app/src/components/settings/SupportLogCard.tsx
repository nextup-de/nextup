"use client";
// Support access card: the log of grants, extensions, ends and sign-ins, with newer / older pages.
import Link from "next/link";
import { DataTable, SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import type { SupportLogView } from "./SupportAccess";
import { hoursKey, WHO } from "./supportLabels";
import { SupportPerson } from "./SupportPerson";
import s from "./settings.module.css";
import styles from "./SupportAccess.module.css";

type Props = { log: SupportLogView[]; newerHref: string | null; olderHref: string | null; time: (iso: string) => string };

export function SupportLogCard({ log, newerHref, olderHref, time }: Props) {
  const t = useT();
  const what = (r: SupportLogView): string => {
    if (r.action === "audit.access.support_granted")
      return r.hours ? t("settingsSupport.logGranted", { duration: t(hoursKey(r.hours)) }) : t("settingsSupport.logGrantedPlain");
    if (r.action === "audit.access.support_extended") return r.until ? t("settingsSupport.logExtended", { time: time(r.until) }) : t("settingsSupport.logExtended", { time: "" });
    if (r.action === "audit.access.support_revoked") return t("settingsSupport.logEnded");
    return t("settingsSupport.logSignin");
  };
  const who = (r: SupportLogView) => (r.who === "admin" ? r.name ?? t(WHO.admin) : t(WHO[r.who]));
  return (
    <div data-testid="settings-support-log">
      <SectionCard name="log" title={t("settingsSupport.logTitle")}>
        {log.length === 0 ? (
          <p className={s.empty} data-testid="settings-support-empty">{t("settingsSupport.logEmpty")}</p>
        ) : (
          <DataTable
            rows={log}
            rowKey={(r) => r.id}
            empty={t("settingsSupport.logEmpty")}
            columns={[
              { key: "when", header: t("settingsSupport.colWhen"), width: "minmax(0, 1fr)", render: (r) => <span data-testid="settings-support-log-row">{time(r.at)}</span> },
              { key: "what", header: t("settingsSupport.colWhat"), width: "minmax(0, 1.4fr)", render: (r) => what(r) },
              { key: "who", header: t("settingsSupport.colWho"), render: (r) => (r.who === "admin" && r.name ? <SupportPerson name={r.name} /> : who(r)) },
            ]}
          />
        )}
        {newerHref || olderHref ? (
          <div className={styles.pager}>
            {newerHref ? <Link className={s.soft} href={newerHref}>{t("settingsSupport.newer")}</Link> : null}
            {olderHref ? <Link className={s.soft} href={olderHref}>{t("settingsSupport.older")}</Link> : null}
          </div>
        ) : null}
      </SectionCard>
    </div>
  );
}
