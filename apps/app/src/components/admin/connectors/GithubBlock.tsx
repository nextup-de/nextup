"use client";
// Console connectors: the company's GitHub App (plan DEV, D4). App ID and Installation ID are typed here; the private key goes to the server
// and never comes back: the field is empty after every save and the block only knows "saved" or "not saved".
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import {
  disconnectConsoleGithub, saveConsoleGithub, setConsoleGithubOn, testConsoleGithub,
  type ConsoleGithubTestState,
} from "@/server/actions/console-github";
import type { ConsoleConnectorState } from "@/server/actions/console-connectors";
import { CODE_KEY } from "./codes";
import { ConnectorCard, Row, STATUS_KEY, Switch, type Note } from "./ConnectorCard";
import { githubStatus, type GithubBlockView } from "./views";
import c from "./Connectors.module.css";
import g from "./GithubBlock.module.css";

export type GithubForm = { appId: string; installationId: string; privateKey: string };
export type GithubActions = {
  test: (form: GithubForm) => Promise<ConsoleGithubTestState>;
  save: (form: GithubForm) => Promise<ConsoleConnectorState>;
  setOn: (on: boolean) => Promise<ConsoleConnectorState>;
  disconnect: () => Promise<ConsoleConnectorState>;
};

/** The buttons' commands: each is one console action with the form as typed. */
export const githubActions: GithubActions = {
  test: (form) => testConsoleGithub(form),
  save: (form) => saveConsoleGithub(form),
  setOn: (on) => setConsoleGithubOn(on),
  disconnect: () => disconnectConsoleGithub(),
};

const MarkIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="6" r="2.5" /><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="9" r="2.5" /><path d="M6 8.5v7" /><path d="M18 11.5c0 4-6 2-11.5 5" /></svg>
);

export function GithubBlock({ view, readOnly, actions = githubActions, lastTest = null }: { view: GithubBlockView; readOnly: boolean; actions?: GithubActions; lastTest?: ConsoleGithubTestState | null }) {
  const t = useT();
  const [form, setForm] = useState<GithubForm>({ appId: view.appId, installationId: view.installationId, privateKey: "" });
  const [note, setNote] = useState<ConsoleConnectorState | null>(null);
  const [test, setTest] = useState<ConsoleGithubTestState | null>(lastTest);
  const [pending, start] = useTransition();
  const set = <K extends keyof GithubForm>(k: K, v: GithubForm[K]) => setForm((s) => ({ ...s, [k]: v }));
  const act = (fn: () => Promise<ConsoleConnectorState>) => { setNote(null); start(async () => setNote(await fn())); };
  const off = pending || readOnly;
  const status = githubStatus(view);
  const notes: Note[] = [];
  if (view.lastError) notes.push({ tone: "error", text: `Last problem: ${view.lastError}` });
  if (!view.vaultOk) notes.push({ tone: "warn", text: t("adminConnectors.errNoVault") });

  return (
    <ConnectorCard
      id="github" testId="console-connectors-github" icon={<MarkIcon />} title="GitHub"
      status={status} statusLabel={t(STATUS_KEY[status])}
      lede="Shows a repository's pull requests, deployments and security findings on a project's Development tool. NextUp reads GitHub as your company's own GitHub App."
      notes={notes}
      toggle={<Switch on={view.on} label="Switch GitHub on" testId="console-connectors-github-switch"
        disabled={off || (!view.on && !view.configured)} onChange={(next) => act(() => actions.setOn(next))} />}
      factsTitle="What NextUp reads"
      facts={[
        { label: "Writes", value: "Nothing. The App holds read permissions only." },
        { label: "Reads", value: "Pull requests with their reviews and checks, deployments and their status, code-scanning and Dependabot alerts, of the repositories a project links." },
        { label: "Never reads", value: "Source code, secrets, secret-scanning alerts, issues, or repositories no project links." },
        { label: "Who sees it", value: "Everyone who can open a linked project sees its repository's facts, as read through your company's App, not through their own GitHub account." },
      ]}>
      <div className={c.fields}>
        <h3 className={c.sub}>Connection</h3>
        <Row id="cg-app" label="App ID">
          <input className={c.input} data-size="short" id="cg-app" data-testid="console-connectors-github-app" inputMode="numeric" value={form.appId} disabled={readOnly} onChange={(e) => set("appId", e.target.value.trim())} autoComplete="off" />
        </Row>
        <Row id="cg-inst" label="Installation ID" hint="The number at the end of the installation's address on GitHub.">
          <input className={c.input} data-size="short" id="cg-inst" data-testid="console-connectors-github-installation" inputMode="numeric" value={form.installationId} disabled={readOnly} onChange={(e) => set("installationId", e.target.value.trim())} autoComplete="off" />
        </Row>
        <Row id="cg-key" label="Private key" hint="Leave empty to keep the saved key of the same App.">
          <span>
            <textarea className={g.key} id="cg-key" data-testid="console-connectors-github-key-input" value={form.privateKey} disabled={readOnly} spellCheck={false} autoComplete="off" rows={6}
              placeholder="Paste the private key (.pem). It is stored sealed and never shown again."
              onChange={(e) => set("privateKey", e.target.value)} />
            <span className={`${c.hint} ${g.keyState}`} data-testid="console-connectors-github-key">{view.hasKey ? "A key is saved." : "No key saved."}</span>
          </span>
        </Row>
      </div>
      <div className={c.foot}>
        {note && !note.ok ? <p className={c.status} data-tone="error" role="alert">{t(CODE_KEY[note.code])}{note.detail ? ` ${note.detail}` : ""}</p> : null}
        {note?.ok ? <p className={c.status} role="status">{t("adminConnectors.saved")}</p> : null}
        <button type="button" className={c.btn} data-testid="console-connectors-github-test" disabled={off} onClick={() => { setNote(null); start(async () => setTest(await actions.test(form))); }}>Test connection</button>
        <button type="button" className={c.btn} data-testid="console-connectors-github-disconnect" disabled={off || !view.hasKey} onClick={() => act(actions.disconnect)}>Disconnect</button>
        <button type="button" className={c.primary} data-testid="console-connectors-github-save" disabled={off} onClick={() => act(async () => {
          const r = await actions.save(form);
          if (r.ok) set("privateKey", "");
          return r;
        })}>{pending ? t("adminConnectors.working") : t("adminConnectors.save")}</button>
      </div>
      {test ? (
        <div className={c.fields} role="status" data-testid="console-connectors-github-result">
          {test.code ? <p className={c.status} data-tone="error" role="alert">{t(CODE_KEY[test.code])}{test.detail ? ` ${test.detail}` : ""}</p> : null}
          {test.ok && test.app ? <p className={c.sub}>{`Connected as ${test.app.name || test.app.slug}, ${test.repositories ?? 0} ${test.repositories === 1 ? "repository" : "repositories"} visible.`}</p> : null}
          {!test.ok && test.checks.length ? <p className={c.sub}>The test failed.</p> : null}
          {test.checks.length ? (
            <ul className={c.checks}>
              {test.checks.map((x) => <li key={x.id} data-ok={x.ok}><span aria-hidden="true">{x.ok ? "✓" : "✗"}</span><strong>{x.label}</strong><span className={c.checkDetail}>{x.detail}</span></li>)}
            </ul>
          ) : null}
        </div>
      ) : null}
    </ConnectorCard>
  );
}
