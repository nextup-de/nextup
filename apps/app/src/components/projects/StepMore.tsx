"use client";
// What an opened step keeps behind "More": the ticket it lives in (and linking one), the asks to the sponsor, its
// facts and its history (DESIGN_RULES §9).
import { useAct, useWorkspace } from "@/components/workspace/contexts";
import { Fold } from "@/components/ui/elements";
import { HELP_TEXT_MAX } from "@/features/projects/result";
import type { ReducedProject, Step } from "@/features/projects/types";
import { columnLabel, systemFrom, toolName, toolOf, TOOLS, type JiraRow } from "@/features/projects/views";
import { useFormat, useLocale, useT } from "@/i18n/client";
import type { StepDetailState } from "./useStepDetail";
import styles from "./Projects.module.css";

export function StepMore({ p, s, jira, sd }: { p: ReducedProject; s: Step; jira: JiraRow; sd: StepDetailState }) {
  const { S, f } = useWorkspace();
  const act = useAct();
  const t = useT();
  const locale = useLocale();
  const fmt = useFormat();
  const { r, send, tool, linkUrl, setLinkUrl, linkKey, setLinkKey, badUrl, help, asking, setAsking, askText, setAskText, askSponsor, story, cycle } = sd;
  return (
    <Fold summary={t("projects.stepMore")} name={"step-more-" + s.id}>
    {(s.external || jira.waiting || r.link) && <div className={styles.sheetField}>
      <span className={styles.fieldLabel}>{t("projects.inATool")}</span>
      {s.external
        ? <span className={styles.muted}>{tool ? toolName(tool, locale) : ""} {s.external.key}{tool?.id === "jira" && jira.state !== "off" ? " · " + t("projects.statusComesBack") : ""}</span>
        : jira.waiting && <span className={styles.muted}>{t("projects.waitingForJira")}</span>}
      {r.link && (
        <form className={styles.inline} aria-label={t("projects.linkThisStep")} onSubmit={(e) => {
          e.preventDefault();
          if (badUrl) return;
          const url = linkUrl.trim();
          const k = linkKey.trim();
          const system = systemFrom(url, k);
          if (send("project.linked", { system, url, key: k }, () => act.project.link(p.id, url, system, k || undefined, s.id))) { setLinkUrl(""); setLinkKey(""); }
        }}>
          <input className={`nh-input ${styles.input} ${styles.grow}`} value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder={t("projects.ticketAddressPlaceholder")} aria-label={t("projects.ticketAddress")} aria-invalid={badUrl ? "true" : undefined} />
          <input className={`nh-input ${styles.input} ${styles.keyInput}`} value={linkKey} onChange={(e) => setLinkKey(e.target.value)} placeholder={t("projects.ticketKeyPlaceholder14")} aria-label={t("projects.ticketKey")} />
          <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={(!linkUrl.trim() && !linkKey.trim()) || badUrl}>{t("projects.linkBtn")}</button>
          {badUrl && <span className="nh-error">{t("projects.onlyHttp")}</span>}
          {linkUrl.trim() && !badUrl && <span className={styles.hint}>{t("projects.goesTo", { tool: toolName(toolOf(systemFrom(linkUrl, linkKey)), locale) })}{TOOLS.some((x) => x.id === systemFrom(linkUrl, linkKey)) ? "" : " " + t("projects.plainLink")}</span>}
        </form>
      )}
    </div>}

    {(help.canAsk || help.asks.length > 0) && (
      <div className={styles.sheetField} data-testid="step-help">
        {help.asks.map((a) => (
          <p key={a.day + a.text} className={styles.muted}>
            {t("projectResult.askSponsorSent", { who: a.toName, date: f(a.day) })}: {a.text}
            {a.answeredDay !== null && " · " + t("projectResult.askSponsorAnswered", { date: f(a.answeredDay) })}
          </p>
        ))}
        {help.canAsk && !asking && <button type="button" className={styles.quiet} onClick={() => setAsking(true)}>{t("projectResult.askSponsor")}</button>}
        {help.canAsk && asking && (
          <form className={styles.inline} aria-label={t("projectResult.askSponsor")} onSubmit={(e) => { e.preventDefault(); askSponsor(); }}>
            <textarea className={`nh-input nh-textarea ${styles.textarea}`} value={askText} onChange={(e) => setAskText(e.target.value)} maxLength={HELP_TEXT_MAX} aria-label={t("projectResult.askSponsorText")} placeholder={t("projectResult.askSponsorText")} autoFocus />
            <span className={styles.actionRow}>
              <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={!askText.trim()}>{t("projectResult.askSponsorSend")}</button>
              <button type="button" className={styles.quiet} onClick={() => { setAsking(false); setAskText(""); }}>{t("common.cancel")}</button>
            </span>
          </form>
        )}
      </div>
    )}

    <dl className={styles.stepFacts}>
      <dt>{t("projects.added")}</dt><dd>{t("projects.addedBy", { day: f(s.addedDay), name: s.by })}</dd>
      <dt>{t("projects.inColumn", { column: columnLabel(s.column, locale) })}</dt><dd>{t("projects.sinceDay", { day: f(s.movedDay) })}{S.day - s.movedDay > 0 ? " · " + fmt.days(S.day - s.movedDay) : ""}</dd>
      {cycle !== null && <><dt>{t("projects.cycleTime")}</dt><dd>{cycle === 0 ? t("projects.cycleSameDay") : t("projects.cycleDays", { days: fmt.days(cycle) })}</dd></>}
    </dl>

    {story.length > 0 && (
      <div className={styles.sheetField}>
        <span className={styles.fieldLabel}>{t("projects.history")}</span>
        <ol className={styles.timeline}>
          {story.map((l) => (
            <li key={l.id} className={styles.tl}><span className={styles.tlDay}>{f(l.day)}</span><span><span className={styles.strong}>{l.by}</span> {l.text}</span></li>
          ))}
        </ol>
      </div>
    )}
    </Fold>
  );
}
