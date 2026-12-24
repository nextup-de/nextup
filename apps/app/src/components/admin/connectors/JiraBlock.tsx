"use client";
// Console connectors: Jira, Cloud or Data Center. The token is typed here, goes to the server and never
// comes back: the block only knows "set" or "not set". Data Center takes a base URL and a personal
// access token, no email.
import { useState, useTransition } from "react";
import { jiraStatus } from "@/features/connectors/status";
import { useFormat, useT } from "@/i18n/client";
import type { T } from "@/i18n";
import type { JiraForm } from "@/features/admin/jira-admin";
import {
  saveConsoleJira, setConsoleJiraOn, syncConsoleJiraNow, testConsoleJira, type ConsoleConnectorState, type ConsoleJiraTestState,
} from "@/server/actions/console-connectors";
import { ConnectorCard, STATUS_KEY, type Note } from "./ConnectorCard";
import { ActionNote, LineIcon, Problem, SecretState, TestAndSave, TextField } from "./ConnectorParts";
import { Row } from "./Row";
import { Switch } from "./Switch";
import type { JiraBlockView } from "@/features/admin/connector-views";
import c from "./Connectors.module.css";

const LinkIcon = () => (
  <LineIcon>
    <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1 1" /><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1-1" />
  </LineIcon>
);

/** What needs someone: a token Jira refuses comes first, then the error itself, and that everything waits until it is fixed. */
function notesOf(t: T, view: JiraBlockView, failing: boolean): Note[] {
  const notes: Note[] = [];
  if (failing && view.lastError) {
    const lastError = `${t("adminConnectors.jiraLastError")}: ${view.lastError}`;
    if (view.tokenRefused) notes.push({ tone: "error", text: t("adminConnectors.jiraTokenRefused") }, { tone: "plain", text: lastError });
    else notes.push({ tone: "error", text: lastError });
    notes.push({ tone: "plain", text: t("adminConnectors.jiraWaits") });
  }
  if (!view.vault) notes.push({ tone: "warn", text: t("adminConnectors.errNoVault") });
  return notes;
}

type FieldsProps = {
  form: JiraForm; set: <K extends keyof JiraForm>(k: K, v: JiraForm[K]) => void;
  tokenSet: boolean; readOnly: boolean;
};

/** The connection: which Jira, its address, who signs in, the project and the two issue types. */
function JiraFields({ form, set, tokenSet, readOnly }: FieldsProps) {
  const t = useT();
  const dc = form.flavor === "dc";
  return (
    <div className={c.fields}>
      <h3 className={c.sub}>{t("adminConnectors.connectionTitle")}</h3>
      <Row label={t("adminConnectors.jiraFlavor")}>
        <div className={c.seg} role="group" aria-label={t("adminConnectors.jiraFlavor")} data-testid="console-connectors-jira-flavor">
          <button type="button" aria-pressed={!dc} disabled={readOnly} onClick={() => set("flavor", "cloud")}>{t("adminConnectors.jiraCloud")}</button>
          <button type="button" aria-pressed={dc} disabled={readOnly} onClick={() => set("flavor", "dc")}>{t("adminConnectors.jiraDc")}</button>
        </div>
      </Row>
      <TextField id="cj-url" label={t("adminConnectors.jiraUrl")} data-testid="console-connectors-jira-url"
        value={form.siteUrl} disabled={readOnly} onText={(v) => set("siteUrl", v)} />
      {dc ? null : (
        <TextField id="cj-email" type="email" label={t("adminConnectors.jiraEmail")} data-testid="console-connectors-jira-email"
          value={form.email} disabled={readOnly} onText={(v) => set("email", v)} />
      )}
      <Row id="cj-token" label={dc ? t("adminConnectors.jiraPat") : t("adminConnectors.jiraToken")} hint={t("adminConnectors.jiraTokenHint")}>
        <span className={c.secret}>
          <input className={c.input} id="cj-token" type="password" data-testid="console-connectors-jira-token-input" value={form.token}
            disabled={readOnly} onChange={(e) => set("token", e.target.value)} autoComplete="new-password" />
          <SecretState set={tokenSet} testId="console-connectors-jira-token" />
        </span>
      </Row>
      <TextField id="cj-key" data-size="short" label={t("adminConnectors.jiraProjectKey")}
        value={form.projectKey} disabled={readOnly} onText={(v) => set("projectKey", v.toUpperCase())} />
      <div className={c.pair}>
        <TypeId id="cj-epic" label={t("adminConnectors.jiraEpicType")} value={form.epicTypeId} readOnly={readOnly} onId={(v) => set("epicTypeId", v)} />
        <TypeId id="cj-step" label={t("adminConnectors.jiraStepType")} value={form.stepTypeId} readOnly={readOnly} onId={(v) => set("stepTypeId", v)} />
      </div>
    </div>
  );
}

/** The id of a Jira issue type. */
function TypeId({ id, label, value, readOnly, onId }: { id: string; label: string; value: string; readOnly: boolean; onId: (v: string) => void }) {
  return (
    <label className={c.field}><span className={c.label}>{label}</span>
      <input className={c.input} id={id} inputMode="numeric" value={value} disabled={readOnly} onChange={(e) => onId(e.target.value.trim())} /></label>
  );
}

/** What the connection test found: a refusal in words, or each check with its result. */
function JiraTestResult({ test }: { test: ConsoleJiraTestState }) {
  const t = useT();
  return (
    <div className={c.fields} role="status">
      {test.code ? <Problem code={test.code} detail={test.detail} /> : null}
      {test.checks.length ? (
        <>
          <p className={c.sub}>{test.ok ? t("adminConnectors.jiraTestOk") : t("adminConnectors.jiraTestFailed")}</p>
          <ul className={c.checks}>
            {test.checks.map((x) => (
              <li key={x.id} data-ok={x.ok}>
                <span aria-hidden="true">{x.ok ? "✓" : "✗"}</span><strong>{x.label}</strong><span className={c.checkDetail}>{x.detail}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

export function JiraBlock({ view, readOnly }: { view: JiraBlockView; readOnly: boolean }) {
  const t = useT();
  const f = useFormat();
  const [form, setForm] = useState<JiraForm>({ ...view.form, token: "" });
  const [note, setNote] = useState<ConsoleConnectorState | null>(null);
  const [test, setTest] = useState<ConsoleJiraTestState | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof JiraForm>(k: K, v: JiraForm[K]) => setForm((s) => ({ ...s, [k]: v }));
  const act = (fn: () => Promise<ConsoleConnectorState>) => { setNote(null); start(async () => setNote(await fn())); };
  const save = async () => {
    const r = await saveConsoleJira(form);
    if (r.ok) set("token", "");
    return r;
  };
  const tryOut = () => { setNote(null); start(async () => setTest(await testConsoleJira(form))); };
  const when = (iso: string | null) => (iso ? f.date(iso, "dateTime") : t("adminConnectors.never"));
  const off = pending || readOnly;
  const status = jiraStatus(view);
  const site = [view.form.siteUrl, view.form.projectKey].filter(Boolean).join(" · ");
  const name = t("adminConnectors.jiraTitle");

  return (
    <ConnectorCard
      id="jira" testId="console-connectors-jira" icon={<LinkIcon />} title={name}
      status={status} statusLabel={t(STATUS_KEY[status])} lede={t("adminConnectors.jiraLede")} notes={notesOf(t, view, status === "error")}
      toggle={<Switch on={view.on} label={t("adminConnectors.switchLabel", { name })} testId="console-connectors-jira-switch"
        disabled={off || (!view.on && !view.configured)} onChange={(next) => act(() => setConsoleJiraOn(next))} />}
      factsTitle={t("adminConnectors.readsTitle")}
      facts={[
        { label: t("adminConnectors.factWrites"), value: t("adminConnectors.jiraWrites") },
        { label: t("adminConnectors.factReads"), value: t("adminConnectors.jiraReadsText") },
        { label: t("adminConnectors.factNeverReads"), value: t("adminConnectors.jiraNever") },
        ...(site ? [{ label: t("adminConnectors.factSite"), value: site }] : []),
      ]}>
      <JiraFields form={form} set={set} tokenSet={view.token === "set"} readOnly={readOnly} />
      <div className={c.foot}>
        <ActionNote note={note} />
        <TestAndSave testLabel={t("adminConnectors.jiraTest")} testId="console-connectors-jira" disabled={off} pending={pending}
          onTest={tryOut} onSave={() => act(save)} />
      </div>
      {test ? <JiraTestResult test={test} /> : null}
      <div className={c.sync}>
        <span>
          <strong>{t("adminConnectors.syncTitle")}</strong>
          {" · "}{t("adminConnectors.syncLine", { run: when(view.lastRunAt), ok: when(view.lastOkAt) })}
        </span>
        {view.on ? (
          <button type="button" className={c.btn} data-testid="console-connectors-jira-sync" disabled={off} onClick={() => act(syncConsoleJiraNow)}>
            {t("adminConnectors.jiraSyncNow")}
          </button>
        ) : null}
      </div>
    </ConnectorCard>
  );
}
