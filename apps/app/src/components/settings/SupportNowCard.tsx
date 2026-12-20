"use client";
// Support access card "Now": open or not, who granted it for how long and why, whether support signed in,
// End now, and the break-glass line.
import { Banner, SectionCard } from "@/components/ui/elements";
import { SUPPORT_GRANT_CHOICES } from "@/features/admin/support-code";
import { useT } from "@/i18n/client";
import type { SupportGrantView } from "./SupportAccess";
import { hoursKey } from "./supportLabels";
import { SupportPerson } from "./SupportPerson";
import type { SupportState } from "./useSupportAccess";
import s from "./settings.module.css";
import styles from "./SupportAccess.module.css";

export function SupportNowCard({ v, grant, breakGlassUntil }: { v: SupportState; grant: SupportGrantView | null; breakGlassUntil: string | null }) {
  const t = useT();
  const { dialog, setDialog, setError, setNotice, notice, error, setEnding, time } = v;
  const durationLabel = (h: number) => ((SUPPORT_GRANT_CHOICES as readonly number[]).includes(h) ? t(hoursKey(h)) : `${h} h`);
  return (
    <div data-testid="settings-support-now">
      <SectionCard
        name="now"
        title={t("settingsSupport.nowTitle")}
        action={dialog === null ? (
          <button className={s.save} type="button" data-testid="settings-support-open"
            disabled={Boolean(grant && !grant.canExtend)}
            onClick={() => { setError(null); setNotice(null); setDialog(grant ? "extend" : "grant"); }}>
            {t(grant ? "settingsSupport.extend" : "settingsSupport.grant")}
          </button>
        ) : null}
      >
        {notice ? <div role="status" data-testid="settings-support-notice"><Banner tone="info">{notice}</Banner></div> : null}
        {error && !dialog ? <div data-testid="settings-support-error"><Banner tone="error">{t(error)}</Banner></div> : null}
        {grant ? (
          <>
            <span className={styles.badge} data-open="">{t("settingsSupport.openBadge", { time: time(grant.until) })}</span>
            <p className={styles.line}>{t("settingsSupport.openLine")}</p>
            <dl className={`${s.well} ${styles.facts}`}>
              <div className={s.wellRow}>
                <dt>{t("settingsSupport.grantedBy")}</dt>
                <dd>{grant.grantedByName ? <><SupportPerson name={grant.grantedByName} />, </> : null}{time(grant.grantedAt)}</dd>
              </div>
              <div className={s.wellRow}><dt>{t("settingsSupport.forLabel")}</dt><dd>{durationLabel(grant.hours)}</dd></div>
              {grant.reason ? <div className={s.wellRow}><dt>{t("settingsSupport.reasonLabel")}</dt><dd>{grant.reason}</dd></div> : null}
              <div className={s.wellRow}>
                <dt>{t("settingsSupport.usedLabel")}</dt>
                <dd>{grant.lastSigninAt ? t("settingsSupport.signedInAt", { time: time(grant.lastSigninAt) }) : t("settingsSupport.notUsed")}</dd>
              </div>
            </dl>
            <div className={styles.actions}>
              <button className={s.ghostDanger} type="button" data-testid="settings-support-end" onClick={() => setEnding(true)}>{t("settingsSupport.end")}</button>
            </div>
          </>
        ) : (
          <>
            <span className={styles.badge}>{t("settingsSupport.noneBadge")}</span>
            <p className={styles.line}>{t("settingsSupport.noneLine")}</p>
          </>
        )}
        <p className={s.cardHint} data-testid="settings-support-bg">
          {breakGlassUntil ? t("settingsSupport.bgOpen", { time: time(breakGlassUntil) }) : t("settingsSupport.bgClosed")}
        </p>
      </SectionCard>
    </div>
  );
}
