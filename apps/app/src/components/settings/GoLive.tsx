"use client";
// Settings -> Go-live (PIL-B1): the stage track, what the stage means, the checklist with a link to each
// section, Check again, the switch with its dialogs and the history. The page's last check is shown, but the
// server runs the checks again before a move; a refusal comes back with fresh checks and replaces the list.
// State lives in useGoLive; the header, switch, cards and checklist groups are the GoLive* files next to this one.
import { Banner, ConfirmDialog, SectionCard } from "@/components/ui/elements";
import type { Agreements as AgreementsMap } from "@/features/pilot/agreements";
import type { Line } from "@/features/pilot/go-live-view";
import type { GoLiveCheck } from "@/features/pilot/go-live";
import { useFormat, useT } from "@/i18n/client";
import { Agreements } from "./Agreements";
import { GoLiveCheckGroup } from "./GoLiveCheckGroup";
import { GoLiveHead } from "./GoLiveHead";
import { GoLiveHistory } from "./GoLiveHistory";
import { GoLiveStageCard } from "./GoLiveStageCard";
import { GoLiveSwitch } from "./GoLiveSwitch";
import { useGoLive } from "./useGoLive";
import s from "./settings.module.css";
import styles from "./GoLive.module.css";

export type GoLiveHistoryRow = { id: string; at: string; from: string | null; to: string; byName: string | null };
type Props = {
  slug: string;
  company: string;
  stage: string;
  /** ISO: the last stage move, or the creation. */
  since: string;
  /** null when the checks could not run at all. */
  checks: GoLiveCheck[] | null;
  /** ISO. */
  checkedAt: string;
  notifications: boolean;
  /** Section key -> where it is and what it is called. */
  links: Record<string, { href: string; label: string }>;
  history: GoLiveHistoryRow[];
  /** The agreements recorded so far (Q9.4), and whether the AI counts as on for them. */
  agreements: AgreementsMap;
  aiOn: boolean;
};

export function GoLive(p: Props) {
  const t = useT();
  const f = useFormat();
  const v = useGoLive(p);
  const { view, checks, at, asking, setAsking, error, notice, pending, recheck, sw, move, stageName } = v;
  if (view.kind === "demo") {
    return (
      <div className={s.page} data-testid="settings-golive-demo">
        <GoLiveHead v={v} company={p.company} stage={p.stage} since={p.since} action={null} />
        <SectionCard><p className={s.help}>{t("settingsGoLive.demo")}</p></SectionCard>
      </div>
    );
  }

  const text = (l: Line) => {
    const vals = { ...l.values };
    if (typeof vals.date === "string") vals.date = f.date(vals.date, "day");
    return t(l.key, vals);
  };

  return (
    <div className={s.page} data-testid="settings-golive">
      <GoLiveHead v={v} company={p.company} stage={p.stage} since={p.since} action={<GoLiveSwitch v={v} />} />
      {notice ? <div role="status" data-testid="settings-golive-notice"><Banner tone="info">{notice}</Banner></div> : null}
      {error ? <div data-testid="settings-golive-error"><Banner tone="error">{error}</Banner></div> : null}

      <GoLiveStageCard view={view} since={p.since} />

      <SectionCard
        name="checks"
        title={t(view.checklistTitle)}
        action={
          <div className={styles.metaRow}>
            <span className={s.cardHint} data-testid="settings-golive-checked">{t("settingsGoLive.checkedAt", { time: f.date(at, "time") })}</span>
            <button type="button" className={s.soft} disabled={pending} onClick={recheck} data-testid="settings-golive-recheck">
              {pending ? t("settingsGoLive.checkRunning") : t("settingsGoLive.checkAgain")}
            </button>
          </div>
        }
      >
        <GoLiveCheckGroup checks={checks} level="needed" count={view.needed} links={p.links} />
        <GoLiveCheckGroup checks={checks} level="recommended" count={view.recommended} links={p.links} />
      </SectionCard>

      <Agreements slug={p.slug} agreements={p.agreements} aiOn={p.aiOn} onSaved={recheck} />

      <GoLiveHistory history={p.history} stageName={stageName} />

      {asking && sw ? (
        <ConfirmDialog
          title={t(sw.dialog.title, { company: p.company })}
          text={sw.to === "pilot" ? t("settingsGoLive.toPilotIntro") : ""}
          lines={sw.dialog.lines.map(text)}
          confirmLabel={t(sw.dialog.confirm)}
          cancelLabel={t("settingsGoLive.cancel")}
          danger={sw.dialog.danger}
          onConfirm={move}
          onCancel={() => setAsking(false)}
          testId="settings-golive-dialog"
        />
      ) : null}
    </div>
  );
}
