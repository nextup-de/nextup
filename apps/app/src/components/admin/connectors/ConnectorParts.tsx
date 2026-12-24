"use client";
// What the connector blocks with a form share: a text field in its row, the answer of the last action, the icon's strokes
// and "set / not set" for a secret that never comes back. Props in, JSX out.
import { useT } from "@/i18n/client";
import type { ConsoleConnectorState } from "@/server/actions/console-connectors";
import { CODE_KEY } from "./codes";
import { Row } from "./Row";
import c from "./Connectors.module.css";

/** The frame of a connector's icon: 18px, drawn in the text colour. */
export function LineIcon({ children }: { children: React.ReactNode }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

type InputProps = Omit<React.ComponentProps<"input">, "id" | "className" | "value" | "onChange">;

/** A labelled text input; `onText` gets what was typed. */
export function TextField({ id, label, hint, value, onText, ...input }: InputProps & {
  id: string; label: string; hint?: string; value: string; onText: (v: string) => void;
}) {
  return (
    <Row id={id} label={label} hint={hint}>
      <input autoComplete="off" {...input} className={c.input} id={id} value={value} onChange={(e) => onText(e.target.value)} />
    </Row>
  );
}

/** Whether a secret is stored: all the page ever learns about it. */
export function SecretState({ set, testId }: { set: boolean; testId: string }) {
  const t = useT();
  return <span className={c.hint} data-testid={testId}>{t(set ? "adminConnectors.set" : "adminConnectors.notSet")}</span>;
}

/** A refusal or a failure in words, with what the other side said. */
export function Problem({ code, detail }: { code: keyof typeof CODE_KEY; detail?: string }) {
  const t = useT();
  return <p className={c.status} data-tone="error" role="alert">{t(CODE_KEY[code])}{detail ? ` ${detail}` : ""}</p>;
}

/** What the last action answered: saved, or why not; nothing before the first one. */
export function ActionNote({ note }: { note: ConsoleConnectorState | null }) {
  const t = useT();
  if (!note) return null;
  return note.ok ? <p className={c.status} role="status">{t("adminConnectors.saved")}</p> : <Problem code={note.error} detail={note.detail} />;
}

/** The buttons of a credentials form: try the connection, save it. */
export function TestAndSave({ testLabel, testId, disabled, pending, onTest, onSave }: {
  testLabel: string; testId: string; disabled: boolean; pending: boolean; onTest: () => void; onSave: () => void;
}) {
  const t = useT();
  return (
    <>
      <button type="button" className={c.btn} data-testid={`${testId}-test`} disabled={disabled} onClick={onTest}>{testLabel}</button>
      <button type="button" className={c.primary} data-testid={`${testId}-save`} disabled={disabled} onClick={onSave}>
        {pending ? t("adminConnectors.working") : t("adminConnectors.save")}
      </button>
    </>
  );
}
