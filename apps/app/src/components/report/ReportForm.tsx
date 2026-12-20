"use client";
import { OPENER_NAMES, PERSON_AREA, TEAM_NAMES } from "@nextup/contracts";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import type { Impact, Kind, useReport } from "./useReport";
import styles from "./ReportButton.module.css";

const KINDS: [Kind, MessageKey][] = [["bug", "report.kindBug"], ["idea", "report.kindIdea"], ["question", "report.kindQuestion"]];
const IMPACTS: [Impact, MessageKey][] = [["blocks", "report.impactBlocks"], ["annoying", "report.impactAnnoying"], ["cosmetic", "report.impactCosmetic"]];

/** What happened: the kind, the text, how much it hurts, for the team who opened and takes it, and the screenshot. */
export function ReportForm({ report, team, askedShots }: { report: ReturnType<typeof useReport>; team: boolean; askedShots: boolean }) {
  const t = useT();
  const {
    kind, setKind, impact, setImpact, description, setDescription, expected, setExpected, openedBy, setOpenedBy,
    assignee, setAssignee, shot, withShot, setWithShot, shotsOk, error, pending, first, send, close,
  } = report;
  return (
    <form onSubmit={send}>
      <div className={styles.eyebrow}>{t("report.eyebrow")}</div>
      <h2 id="report-title" className={styles.title}>{t("report.whatHappened")}</h2>

      <div className={styles.chips} role="radiogroup" aria-label={t("report.kindLabel")}>
        {KINDS.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} data-on={kind === k} className={styles.chip} onClick={() => setKind(k)}>
            {t(label)}
          </button>
        ))}
      </div>

      <label className={styles.textLabel} htmlFor="report-what">
        {kind === "idea" ? t("report.yourIdea") : kind === "question" ? t("report.yourQuestion") : t("report.whatHappenedLabel")}
      </label>
      <textarea
        id="report-what"
        ref={first}
        className={styles.textarea}
        rows={4}
        maxLength={4000}
        required
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder={kind === "bug" ? t("report.placeholder") : ""}
      />

      {kind === "bug" && (
        <>
          <label className={styles.textLabel} htmlFor="report-expected">{t("report.expectLabel")}</label>
          <textarea id="report-expected" className={styles.textarea} rows={2} maxLength={2000} value={expected} onChange={(e) => setExpected(e.target.value)} />

          <div className={styles.textLabel}>{t("report.howMuch")}</div>
          <div className={styles.chips} role="radiogroup" aria-label={t("report.impactLabel")}>
            {IMPACTS.map(([i, label]) => (
              <button key={i} type="button" role="radio" aria-checked={impact === i} data-on={impact === i} className={styles.chip} onClick={() => setImpact(i)}>
                {t(label)}
              </button>
            ))}
          </div>
        </>
      )}

      {team && (
        <>
          <div className={styles.textLabel}>{t("report.openedBy")}</div>
          <div className={styles.chips} role="radiogroup" aria-label={t("report.openedBy")}>
            {[...OPENER_NAMES, ""].map((n) => (
              <button key={n || "unknown"} type="button" role="radio" aria-checked={openedBy === n} data-on={openedBy === n} className={styles.chip} onClick={() => setOpenedBy(n)}>
                {n ? <>{n} <span className={styles.chipNote}>{PERSON_AREA[n as keyof typeof PERSON_AREA]}</span></> : t("report.unknownPerson")}
              </button>
            ))}
          </div>

          <div className={styles.textLabel}>{t("report.assignTo")} <span className={styles.optional}>{t("report.optional")}</span></div>
          <div className={styles.chips} role="radiogroup" aria-label={t("report.assignTo")}>
            {["", ...TEAM_NAMES].map((n) => (
              <button key={n || "nobody"} type="button" role="radio" aria-checked={assignee === n} data-on={assignee === n} className={styles.chip} onClick={() => setAssignee(n)}>
                {n ? <>{n} <span className={styles.chipNote}>{PERSON_AREA[n as keyof typeof PERSON_AREA]}</span></> : t("report.nobodyYet")}
              </button>
            ))}
          </div>
        </>
      )}

      {shot ? (
        <div className={styles.shot}>
          <label className={styles.shotToggle}>
            <input type="checkbox" checked={withShot} onChange={(e) => setWithShot(e.target.checked)} />
            {t("report.includeShot")}
          </label>
          {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made on this page, nothing for next/image to optimise */}
          <img src={shot} alt={t("report.shotAlt")} className={styles.shotImg} data-off={!withShot} />
          <p className={styles.fine}>{t("report.shotFine")}</p>
        </div>
      ) : askedShots && !shotsOk ? null : (
        <p className={styles.fine}>{t("report.noShot")}</p>
      )}

      <p className={styles.fine}>
        {t("report.sentAlong")}
      </p>

      {error && <p className={styles.error} role="alert">{error}</p>}

      <div className={styles.actions}>
        <button type="submit" className="nh-btn nh-btn-primary" disabled={pending || !description.trim()}>
          {pending ? t("report.sending") : t("report.send")}
        </button>
        <button type="button" className="nh-btn nh-btn-ghost" onClick={close}>{t("common.cancel")}</button>
      </div>
    </form>
  );
}
