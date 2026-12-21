"use client";
// Settings -> Support access (SEC-S1, D7): the Now card, the grant / extend dialog, the code shown once,
// End now with a confirm step, the break-glass line and the log. Every change calls settings/support.ts.
// State lives in useSupportAccess; the cards and the dialog are the Support* files next to this one.
import { ConfirmDialog, SecretOnce, SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import { SupportDialog } from "./SupportDialog";
import { SupportLogCard } from "./SupportLogCard";
import { SupportNowCard } from "./SupportNowCard";
import { useSupportAccess } from "./useSupportAccess";
import s from "./settings.module.css";
import styles from "./SupportAccess.module.css";

export type SupportGrantView = {
  /** ISO. */
  until: string;
  canExtend: boolean;
  grantedByName: string | null;
  grantedAt: string;
  hours: number;
  reason: string | null;
  lastSigninAt: string | null;
};
export type SupportLogView = {
  id: string;
  at: string;
  action: string;
  who: "admin" | "console" | "break-glass" | "support" | "system";
  /** The company member's name when `who` is admin. */
  name: string | null;
  hours: number | null;
  until: string | null;
};
type Props = {
  slug: string;
  grant: SupportGrantView | null;
  /** ISO, only while the server's window is open. */
  breakGlassUntil: string | null;
  log: SupportLogView[];
  newerHref: string | null;
  olderHref: string | null;
};

export function SupportAccess({ slug, grant, breakGlassUntil, log, newerHref, olderHref }: Props) {
  const t = useT();
  const v = useSupportAccess(slug);
  const { code, setCode, dialog, ending, setEnding, endNow, time } = v;

  return (
    <div className={s.page} data-testid="settings-support">
      <SupportNowCard v={v} grant={grant} breakGlassUntil={breakGlassUntil} />

      {code ? (
        <div role="status" data-testid="settings-support-shown">
          <SectionCard name="shown" title={t("settingsSupport.shownTitle")}>
            <SecretOnce value={code} note={t("settingsSupport.shownHint")} copyLabel={t("settingsSupport.copy")} copiedLabel={t("settingsSupport.copied")} testId="settings-support-code" />
            <div className={styles.actions}>
              <button className={s.soft} type="button" data-testid="settings-support-shown-done" onClick={() => setCode(null)}>{t("settingsSupport.shownDone")}</button>
            </div>
          </SectionCard>
        </div>
      ) : null}

      <SupportLogCard log={log} newerHref={newerHref} olderHref={olderHref} time={time} />

      {dialog ? <SupportDialog v={v} dialog={dialog} /> : null}

      {ending ? (
        <ConfirmDialog
          title={t("settingsSupport.end")}
          text={t("settingsSupport.endAsk")}
          confirmLabel={t("settingsSupport.endYes")}
          cancelLabel={t("settingsSupport.cancel")}
          danger
          onConfirm={endNow}
          onCancel={() => setEnding(false)}
          testId="settings-support-end-dialog"
        />
      ) : null}
    </div>
  );
}
