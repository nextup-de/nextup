"use client";
// The routing page's test box: which route the keywords of a typed text would propose.
import type { Knowledge } from "@/features/knowledge";
import { seatLine } from "@/features/settings/routing-view";
import { useT } from "@/i18n/client";
import type { RoutingState } from "./useRoutingEditor";
import s from "./settings.module.css";
import r from "./RoutingEditor.module.css";

export function RoutingProbe({ v, knowledge: k }: { v: RoutingState; knowledge: Knowledge }) {
  const t = useT();
  const { probe, setProbe, proposal, hit, hits, role } = v;
  return (
    <section className={s.card}>
      <div className={s.cardHead}>
        <h2 className={s.cardTitle}>{t("settingsOrg.routeTestTitle")}</h2>
        <span className={r.note}>{t("settingsOrg.routeKeywordsOnly")} <span className={r.badge}>{t("settingsOrg.routeProposal")}</span></span>
      </div>
      <input className={s.input} value={probe} onChange={(e) => setProbe(e.target.value)} placeholder={t("settingsOrg.routeTestPlaceholder")}
        aria-label={t("settingsOrg.routeTestTitle")} data-testid="settings-routing-probe" />
      {proposal ? (
        <div className={r.result} data-testid="settings-routing-probe-result">
          {hit ? (
            <>
              <span aria-hidden="true">→</span>
              <div>
                <div><strong>{hit.type}</strong> <span className={s.mute}>· {t("settingsOrg.routeHits", { n: String(hits), pct: String(proposal.confidence) })}</span></div>
                <div className={s.mute}>{[role(hit.ownerRoleId)?.title, seatLine(k, hit.ownerRoleId)].filter(Boolean).join(" · ")}</div>
              </div>
            </>
          ) : <span className={s.mute}>{t("settingsOrg.routeTestNone")}</span>}
        </div>
      ) : null}
    </section>
  );
}
