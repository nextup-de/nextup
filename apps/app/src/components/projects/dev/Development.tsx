"use client";
import { useEffect, useMemo, useState } from "react";
import { devView, type DevView, type PullRow } from "@/features/github/dev-view";
import { projectRepo } from "@/features/github/repo";
import { DEV_CONNECT_EVENT, type Coverage, type DevAnswer, type DevConnectDetail, type DevFacts } from "@/features/github/types";
import type { ReducedProject } from "@/features/projects/types";
import type { JiraRow } from "@/features/projects/views";
import type { MessageKey } from "@/i18n";
import { useLocale, useT } from "@/i18n/client";
import { useIdInUrl } from "@/lib/use-url-id";
import { useRights } from "../parts";
import { CreateStepDialog } from "../steps/CreateStepDialog";
import { StepPanel } from "../steps/StepPanel";
import { ConnectDialog } from "./ConnectDialog";
import { PullPanel } from "./PullPanel";
import { connectIsMine, findingPreset } from "./scope";
import styles from "./Dev.module.css";

const GROUP_LABEL = { review: "projectDev.groupReview", failing: "projectDev.groupFailing", draft: "projectDev.groupDraft", merged: "projectDev.groupMerged" } as const satisfies Record<string, MessageKey>;
const SHOWN = 30;

export type DevelopmentProps = {
  p: ReducedProject;
  answer: DevAnswer;
  /** The last facts of this same scope, shown greyed while GitHub is offline (D15). */
  stale?: DevFacts | null;
  jira: JiraRow;
  ids: DevConnectDetail;
  /** After a repository was linked: the tool reads again. */
  onLink: () => void;
  onRetry: () => void;
};

export function Development({ p, answer, stale = null, jira, ids, onLink, onRetry }: DevelopmentProps) {
  const t = useT();
  const rights = useRights(p);
  const repository = projectRepo(p);
  const [connect, setConnect] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  useIdInUrl(open, setOpen, "step");
  useEffect(() => {
    const listen = (event: Event) => { if (connectIsMine((event as CustomEvent<DevConnectDetail>).detail, ids)) setConnect(true); };
    window.addEventListener(DEV_CONNECT_EVENT, listen);
    return () => window.removeEventListener(DEV_CONNECT_EVENT, listen);
  }, [ids.projectId, ids.pageId, ids.toolId]); // eslint-disable-line react-hooks/exhaustive-deps

  const facts = answer.state === "ok" ? answer.facts : answer.state === "offline" ? stale : null;
  const body = facts
    ? <Facts p={p} facts={facts} grey={answer.state !== "ok"} onOpenStep={setOpen} />
    : null;
  return <div className={styles.tool}>
    <div className={styles.conn}>
      {answer.state === "ok" && <><span className={styles.dot} aria-hidden="true" /><strong>{t("projectDev.github")} · {t("projectDev.connected")}</strong><span>· {answer.facts.repository}</span></>}
      {rights.link && <button type="button" className={styles.linkBtn} onClick={() => setConnect(true)}>{t("projectDev.headConnect")}</button>}
    </div>
    {answer.state !== "ok" && <Notice p={p} answer={answer} stale={stale} canLink={rights.link} onConnect={() => setConnect(true)} onRetry={onRetry} />}
    {body}
    {connect && <ConnectDialog p={p} answer={answer} repository={repository?.url.replace("https://github.com/", "") ?? null} onClose={() => setConnect(false)} onLinked={onLink} />}
    {open && <StepPanel p={p} stepId={open} jira={jira} onClose={() => setOpen(null)} />}
  </div>;
}

function Notice({ p, answer, stale, canLink, onConnect, onRetry }: { p: ReducedProject; answer: Exclude<DevAnswer, { state: "ok" }>; stale: DevFacts | null; canLink: boolean; onConnect: () => void; onRetry: () => void }) {
  const t = useT();
  const locale = useLocale();
  if (answer.state === "not-configured" && answer.reason === "connector") return <div className={styles["state-box"]} role="status"><h3>{t("projectDev.notConnectedTitle")}</h3><p>{t("projectDev.notConnectedHint")}</p></div>;
  if (answer.state === "not-configured" && answer.reason === "disabled") return <div className={styles["state-box"]} role="status"><p>{t("projectDev.disabled")}</p></div>;
  if (answer.state === "not-configured") return <div className={styles["state-box"]} role="status">
    <h3>{t("projectDev.noRepositoryTitle")}</h3>
    {canLink ? <button type="button" className="nh-btn nh-btn-primary nh-btn-sm" onClick={onConnect}>{t("projectDev.linkRepository")}</button> : <p>{t("projectDev.noRepositoryHint", { name: p.lead })}</p>}
  </div>;
  if (answer.state === "no-access") return <div className={styles["state-box"]} role="status"><h3>{t("projectDev.noAccess")}</h3></div>;
  return <div className={styles["state-box"]} role="status">
    <h3>{t("projectDev.offline")}</h3>
    <button type="button" className="nh-btn nh-btn-secondary nh-btn-sm" onClick={onRetry}>{t("projectDev.retry")}</button>
    {stale && <p>{t("projectDev.listFrom", { time: new Date(stale.fetchedAt).toLocaleString(locale) })}</p>}
  </div>;
}

function Facts({ p, facts, grey, onOpenStep }: { p: ReducedProject; facts: DevFacts; grey: boolean; onOpenStep: (id: string) => void }) {
  const t = useT();
  const rights = useRights(p);
  const view = useMemo(() => devView(facts, p, { now: new Date() }), [facts, p]);
  const [pull, setPull] = useState<number | null>(null);
  const [making, setMaking] = useState<DevView["findings"][number] | null>(null);
  const selected = view.groups.flatMap((g) => g.pulls).find((x) => x.number === pull) ?? null;
  const incomplete = Object.values(facts.coverage).some((c) => c !== "complete");
  return <div className={grey ? styles.grey : undefined}>
    <Numbers view={view} />
    {incomplete && <p className={styles.note} role="note">{t("projectDev.partial")}</p>}
    <div className={styles.cols}>
      <PullList view={view} onPick={setPull} onOpenStep={onOpenStep} />
      <div className={styles.side}>
        <Deployments view={view} coverage={facts.coverage.deployments} />
        <Security view={view} coverage={view.coverage.security} canMake={rights.addStep} onMake={setMaking} />
      </div>
    </div>
    {selected && <PullPanel pull={selected} onClose={() => setPull(null)} onOpenStep={(id) => { setPull(null); onOpenStep(id); }} />}
    {making && <CreateStepDialog p={p} open onClose={() => setMaking(null)} preset={findingPreset(making)} />}
  </div>;
}

function Numbers({ view }: { view: DevView }) {
  const t = useT();
  const label = (c: Coverage): string => (c === "partial" ? t("projectDev.metricPartial") : t("projectDev.metricUnavailable"));
  const cell = (key: MessageKey, value: number | null, coverage: Coverage, unit?: string, tone?: "danger") => {
    const shown = value === null ? (coverage === "complete" ? "–" : label(coverage)) : String(value);
    return <li className={styles.number} data-tone={value !== null && value > 0 ? tone : undefined}>
      <span className={styles.label}>{t(key)}</span>
      <span className={styles.value}>{shown}{value !== null && unit && <> <small>{unit}</small></>}</span>
    </li>;
  };
  const n = view.numbers;
  return <ul className={styles.numbers}>
    {cell("projectDev.metricOpen", n.open, view.coverage.open)}
    {cell("projectDev.metricMerge", n.timeToMergeDays, view.coverage.timeToMerge, t("projectDev.metricMergeUnit"))}
    {cell("projectDev.metricDeploys", n.deploysThisMonth, view.coverage.deploys)}
    {cell("projectDev.metricSecurity", n.securityHigh, view.coverage.security, undefined, "danger")}
  </ul>;
}

function PullList({ view, onPick, onOpenStep }: { view: DevView; onPick: (n: number) => void; onOpenStep: (id: string) => void }) {
  const t = useT();
  const rows = view.groups.flatMap((g) => g.pulls.map((x) => ({ group: g.state, pull: x })));
  const shown = rows.slice(0, SHOWN);
  const line = (x: PullRow) => [`#${x.number}`, x.author, x.approvals > 0 ? t("projectDev.approvalsSeen", { count: x.approvals }) : null].filter(Boolean).join(" · ");
  return <section className={styles.card} aria-label={t("projectDev.pullsTitle")}>
    <h3>{t("projectDev.pullsTitle")} <span>{t("projectDev.pullsLinked")}</span></h3>
    <p className={styles.empty}>{t("projectDev.pullsScope")}{rows.length > SHOWN && ` · ${t("projectDev.pullsShown", { count: SHOWN })}`}</p>
    <ul className={styles.list}>
      {shown.map(({ group, pull }) => <li key={pull.number}>
        <button type="button" className={styles.pull} onClick={() => onPick(pull.number)}>
          <span className={styles.state} data-state={group}>{t(GROUP_LABEL[group])}</span>
          <span className={styles.text}><span className={styles.title}>{pull.title}</span><span className={styles.meta}>{line(pull)}</span></span>
        </button>
        {pull.stepId && pull.stepKey
          ? <button type="button" className={styles.chip} onClick={() => onOpenStep(pull.stepId as string)}>{pull.stepKey}</button>
          : pull.candidates.length > 1 && <button type="button" className={styles.chip} data-choose="true" onClick={() => onPick(pull.number)}>{t("projectDev.chooseStep")}</button>}
      </li>)}
    </ul>
  </section>;
}

function Deployments({ view, coverage }: { view: DevView; coverage: Coverage }) {
  const t = useT();
  const locale = useLocale();
  return <section className={styles.card} aria-label={t("projectDev.deploymentsTitle")}>
    <h3>{t("projectDev.deploymentsTitle")}</h3>
    {coverage === "unavailable" && <p className={styles.empty}>{t("projectDev.unavailable")}</p>}
    <ul className={styles.list}>
      {view.deployments.map((d) => <li key={d.environment} className={styles.env}>
        <span><span className={styles.dot} aria-hidden="true" data-state={d.state} />{d.environment}</span>
        <a className={styles.meta} href={d.url} target="_blank" rel="noopener noreferrer">{d.ref} · {new Date(d.at).toLocaleDateString(locale, { day: "numeric", month: "short" })}</a>
      </li>)}
    </ul>
  </section>;
}

function Security({ view, coverage, canMake, onMake }: { view: DevView; coverage: Coverage; canMake: boolean; onMake: (f: DevView["findings"][number]) => void }) {
  const t = useT();
  const high = view.numbers.securityHigh;
  const findings = view.findings.filter((f) => f.severity === "high" || f.severity === "critical");
  return <section className={styles.card} aria-label={t("projectDev.securityTitle")}>
    <h3>{t("projectDev.securityTitle")} {high !== null && high > 0 && <span className={styles.sev}>{t("projectDev.securityHigh", { count: high })}</span>}</h3>
    {coverage !== "complete" && <p className={styles.empty}>{coverage === "partial" ? t("projectDev.partial") : t("projectDev.unavailable")}</p>}
    {findings.map((f) => <div key={f.id} className={styles.finding}>
      <p>{f.text}</p>
      {canMake && <button type="button" className={styles.linkBtn} onClick={() => onMake(f)}>{t("projectDev.makeStep")} →</button>}
    </div>)}
  </section>;
}
