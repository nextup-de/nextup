"use client";
// Data and privacy card: the data exports (company or one person), who asked, their status, download, and
// "mark delivered" for a person's export handed over outside the app.
import { DataTable, PersonFace, SectionCard } from "@/components/ui/elements";
import { useFormat, useT } from "@/i18n/client";
import type { PrivacyPageData } from "@/server/actions/settings/privacy";
import type { PrivacyState } from "./usePrivacySettings";
import s from "./settings.module.css";
import p from "./PrivacySettings.module.css";

export function PrivacyExportsCard({ v, slug, data }: { v: PrivacyState; slug: string; data: PrivacyPageData }) {
  const t = useT();
  const f = useFormat();
  const { exports, exportStatus, pending, exportCompany, setMarking } = v;
  const statusOf = (e: PrivacyPageData["exports"][number]) =>
    e.status === "ready" ? t("settingsPrivacy.statusReady") : e.status === "expired" ? t("settingsPrivacy.statusExpired")
      : e.status === "failed" ? t("settingsPrivacy.statusFailed") : t("settingsPrivacy.statusPreparing");
  return (
    <SectionCard
      name="exports"
      title={t("settingsPrivacy.cardExports")}
      action={<button type="button" className={s.save} disabled={pending} onClick={exportCompany} data-testid="settings-privacy-export-company">{t("settingsPrivacy.exportCompany")}</button>}
    >
      {exportStatus ? <p className={s.fieldError} role="alert">{exportStatus}</p> : null}
      {exports.length === 0 ? (
        <p className={p.empty} data-testid="settings-privacy-exports-empty">{t("settingsPrivacy.exportsEmpty")}</p>
      ) : (
        <DataTable
          rows={exports}
          rowKey={(e) => e.id}
          empty={t("settingsPrivacy.exportsEmpty")}
          columns={[
            {
              key: "what", header: t("settingsPrivacy.colWhat"),
              render: (e) => (
                <span data-testid="settings-privacy-exports-row">
                  {e.kind === "company" ? t("settingsPrivacy.whatCompany") : `${t("settingsPrivacy.whatPerson")} (${t(e.deliverTo === "person" ? "settingsPrivacy.toPerson" : "settingsPrivacy.toAdmin")})`}
                </span>
              ),
            },
            {
              key: "by", header: t("settingsPrivacy.colRequested"),
              render: (e) => {
                const name = data.names[e.requestedByUserId] ?? "";
                return name ? <span className={p.person}><PersonFace name={name} size="sm" />{name}, {f.date(e.createdAt, "dayMonth")}</span> : f.date(e.createdAt, "dayMonth");
              },
            },
            {
              key: "status", header: t("settingsPrivacy.colStatus"),
              render: (e) => (
                <>
                  {statusOf(e)}
                  {e.status === "failed" ? <span className={p.err}>{t("settingsPrivacy.failedLine")}</span> : null}
                  {e.downloadable ? (
                    <>{" "}<a className={s.soft} href={`/api/${slug}/exports/${e.id}`} data-testid="settings-privacy-download">{t("settingsPrivacy.download")}</a></>
                  ) : null}
                  {e.delivered ? (
                    <span className={p.delivered} data-testid="settings-privacy-delivered">
                      {t("settingsPrivacy.deliveredLine", { date: f.date(e.delivered.at, "dayMonth") })}
                      {e.delivered.byUserId && data.names[e.delivered.byUserId] ? ` · ${t("settingsPrivacy.deliveredBy", { name: data.names[e.delivered.byUserId] })}` : ""}
                      {e.delivered.note ? ` · ${e.delivered.note}` : ""}
                    </span>
                  ) : e.markable ? (
                    <>{" "}<button type="button" className={s.soft} disabled={pending} onClick={() => setMarking({ id: e.id, note: "", error: null })} data-testid="settings-privacy-mark-delivered">{t("settingsPrivacy.markDelivered")}</button></>
                  ) : null}
                </>
              ),
            },
            { key: "expires", header: t("settingsPrivacy.colExpires"), render: (e) => (e.status === "expired" || e.status === "failed" ? "–" : f.date(e.expiresAt, "dayMonth")) },
          ]}
        />
      )}
      <p className={s.help}>{t("settingsPrivacy.exportsHint")}</p>
    </SectionCard>
  );
}
