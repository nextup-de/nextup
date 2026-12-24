"use client";
// Console connectors: the directory sync. Source (Entra | SuccessFactors), switch, Run now, last
// run, counts and last error; for SuccessFactors also the credentials form with Test connection. The private key
// is typed here, goes to the server and never comes back: the block only knows "set" or "not set".
import { useState, useTransition } from "react";
import { directoryStatus } from "@/features/connectors/status";
import type { DirectorySourceKind } from "@/features/directory";
import type { T } from "@/i18n";
import { useFormat, useT } from "@/i18n/client";
import { runDirectoryNowAction, setDirectoryAction } from "@/server/actions/directory-admin";
import { saveSuccessFactorsAction, testSuccessFactorsAction, type SuccessFactorsTestState } from "@/server/actions/successfactors-admin";
import type { ConsoleConnectorState } from "@/server/actions/console-connectors";
import { ConnectorCard, STATUS_KEY, type Note } from "./ConnectorCard";
import { ActionNote, LineIcon, SecretState, TestAndSave, TextField } from "./ConnectorParts";
import { Row } from "./Row";
import { Switch } from "./Switch";
import type { DirectoryBlockView } from "@/features/admin/connector-views";
import c from "./Connectors.module.css";

const TreeIcon = () => (
  <LineIcon>
    <rect x="9" y="3" width="6" height="5" rx="1" /><rect x="3" y="16" width="6" height="5" rx="1" /><rect x="15" y="16" width="6" height="5" rx="1" />
    <path d="M12 8v4M6 16v-2h12v2" />
  </LineIcon>
);

/** The answer of the connection test in one line. */
function testLineOf(t: T, test: SuccessFactorsTestState): string {
  if (test.ok) return t("adminConnectors.sfTestOk");
  const why = test.detail === "not configured" ? t("adminConnectors.sfTestNotConfigured") : test.detail;
  return `${t("adminConnectors.sfTestFailed")}: ${why}`;
}

type Credentials = DirectoryBlockView["successFactors"] & { privateKey: string };

/** The SuccessFactors sign-in: host, company, client, API user and the private key. */
function SuccessFactorsFields({ form, set, keySet, readOnly }: {
  form: Credentials; set: (k: keyof Credentials, v: string) => void; keySet: boolean; readOnly: boolean;
}) {
  const t = useT();
  const off = { disabled: readOnly };
  return (
    <>
      <h3 className={c.sub}>{t("adminConnectors.sfTitle")}</h3>
      <TextField id="sf-host" label={t("adminConnectors.sfHost")} hint={t("adminConnectors.sfHostHint")} data-testid="console-connectors-sf-host"
        value={form.apiHost} onText={(v) => set("apiHost", v)} {...off} />
      <TextField id="sf-company" label={t("adminConnectors.sfCompanyId")} value={form.companyId} onText={(v) => set("companyId", v)} {...off} />
      <TextField id="sf-client" label={t("adminConnectors.sfClientId")} value={form.clientId} onText={(v) => set("clientId", v)} {...off} />
      <TextField id="sf-user" label={t("adminConnectors.sfApiUser")} value={form.apiUserId} onText={(v) => set("apiUserId", v)} {...off} />
      <Row id="sf-key" label={t("adminConnectors.sfKey")} hint={t("adminConnectors.sfKeyHint")}>
        <span className={c.secret}>
          <textarea className={c.input} id="sf-key" rows={4} data-testid="console-connectors-sf-key-input" value={form.privateKey}
            onChange={(e) => set("privateKey", e.target.value)} autoComplete="off" spellCheck={false} {...off} />
          <SecretState set={keySet} testId="console-connectors-sf-key" />
        </span>
      </Row>
    </>
  );
}

export function DirectoryBlock({ view, readOnly }: { view: DirectoryBlockView; readOnly: boolean }) {
  const t = useT();
  const f = useFormat();
  const [source, setSource] = useState<DirectorySourceKind>(view.source);
  const [form, setForm] = useState<Credentials>({ ...view.successFactors, privateKey: "" });
  const [note, setNote] = useState<ConsoleConnectorState | null>(null);
  const [test, setTest] = useState<SuccessFactorsTestState | null>(null);
  const [pending, start] = useTransition();
  const off = pending || readOnly;
  const status = directoryStatus(view);
  const sf = source === "successfactors";
  const set = (k: keyof Credentials, v: string) => setForm((s) => ({ ...s, [k]: v }));
  const act = (fn: () => Promise<ConsoleConnectorState>) => { setNote(null); start(async () => setNote(await fn())); };
  const when = (iso: string | null) => (iso ? f.date(iso, "dateTime") : t("adminConnectors.never"));
  const notes: Note[] = [];
  if (status === "off") notes.push({ tone: "plain", text: t("adminConnectors.dirOffLine") });
  if (view.lastError) {
    const lastError = `${t("adminConnectors.dirLastError")}: ${view.lastError}`;
    notes.push({ tone: "error", text: lastError }, { tone: "plain", text: t("adminConnectors.dirWaits") });
  }
  if (sf && !view.vault) notes.push({ tone: "warn", text: t("adminConnectors.errNoVault") });
  const choose = (picked: string) => {
    const next = picked === "successfactors" ? "successfactors" : "graph";
    setSource(next);
    act(() => setDirectoryAction(view.on, next));
  };
  const tryOut = () => { setNote(null); start(async () => setTest(await testSuccessFactorsAction())); };
  const save = async () => {
    const r = await saveSuccessFactorsAction(form);
    if (r.ok) set("privateKey", "");
    return r;
  };
  const name = t("adminConnectors.dirTitle");
  return (
    <ConnectorCard
      id="directory" testId="console-connectors-directory" icon={<TreeIcon />} title={name}
      status={status} statusLabel={t(STATUS_KEY[status])} lede={t("adminConnectors.dirLede")} notes={notes}
      toggle={<Switch on={view.on} label={t("adminConnectors.switchLabel", { name })} testId="console-connectors-directory-switch"
        disabled={off} onChange={(next) => act(() => setDirectoryAction(next, source))} />}
      factsTitle={t("adminConnectors.readsTitle")}
      facts={[
        { label: t("adminConnectors.factReads"), value: t("adminConnectors.dirReads") },
        { label: t("adminConnectors.factNeverReads"), value: t("adminConnectors.dirNever") },
      ]}>
      <div className={c.fields}>
        <Row id="dir-source" label={t("adminConnectors.dirSource")}>
          <select className={c.input} id="dir-source" data-testid="console-connectors-directory-source" value={source} disabled={off}
            onChange={(e) => choose(e.target.value)}>
            <option value="graph">{t("adminConnectors.dirSourceGraph")}</option>
            <option value="successfactors">{t("adminConnectors.dirSourceSuccessfactors")}</option>
          </select>
        </Row>
        {sf ? <p className={c.hint} data-testid="console-connectors-directory-orgchart">{t("adminConnectors.dirOrgChartOnly")}</p> : null}
      </div>
      {sf ? (
        <div className={c.fields} data-testid="console-connectors-directory-credentials">
          <SuccessFactorsFields form={form} set={set} keySet={view.key === "set"} readOnly={readOnly} />
          <div className={c.foot}>
            <TestAndSave testLabel={t("adminConnectors.sfTest")} testId="console-connectors-sf" disabled={off} pending={pending}
              onTest={tryOut} onSave={() => act(save)} />
          </div>
          {test ? (
            <p className={c.status} data-tone={test.ok ? undefined : "error"} role="status" data-testid="console-connectors-sf-test-result">
              {testLineOf(t, test)}
            </p>
          ) : null}
        </div>
      ) : null}
      <div className={c.foot}>
        <ActionNote note={note} />
      </div>
      <div className={c.sync}>
        <span data-testid="console-connectors-directory-on">
          <strong>{t("adminConnectors.syncTitle")}</strong> · {t(view.on ? "adminConnectors.on" : "adminConnectors.off")}
          {" · "}<span data-testid="console-connectors-directory-run">{t("adminConnectors.dirLastRun")}: {when(view.lastRunAt)}</span>
          {" · "}{t("adminConnectors.dirLastOk")}: {when(view.lastOkAt)}
          <br /><span data-testid="console-connectors-directory-counts">{t("adminConnectors.dirCounts", { ...view.counts })}</span>
        </span>
        {view.on ? (
          <button type="button" className={c.btn} data-testid="console-connectors-directory-run-now" disabled={off} onClick={() => act(runDirectoryNowAction)}>
            {t("adminConnectors.dirRunNow")}
          </button>
        ) : null}
      </div>
      <span className={c.hint}>{t("adminConnectors.dirHint")}</span>
    </ConnectorCard>
  );
}
