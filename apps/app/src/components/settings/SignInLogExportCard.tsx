"use client";
// Sign-in card: the audit log export (off, syslog or a daily file), a test record, and when it last went out.
import { SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import { saveLogExportAction, sendTestRecordAction, setLogExportOnAction } from "@/server/actions/settings/sign-in";
import { Foot, Row } from "./SettingsParts";
import { stamp } from "./signInLabels";
import { SignInNote } from "./SignInNote";
import type { SignInView } from "./SignInSettings";
import { SignInStatus } from "./SignInStatus";
import { SignInTestLine } from "./SignInTestLine";
import type { SignInSettingsState } from "./useSignInSettings";
import s from "./settings.module.css";
import styles from "./SignInSettings.module.css";

export function SignInLogExportCard({ v, view }: { v: SignInSettingsState; view: SignInView }) {
  const t = useT();
  const { pending, run, fields, target, setTarget, exportTest, setExportTest } = v;
  const { logsink } = view;
  return (
    <div data-testid="signin-logsink">
      <SectionCard name="logsink" title={t("settingsSignIn.exportTitle")}>
        <SignInStatus state={logsink.state} toggle={{ card: "logsink", on: logsink.on, change: (on) => run("logsink", () => setLogExportOnAction(view.slug, on)), disabled: logsink.target === "off", pending }} />
        <form className={styles.form} onSubmit={(e) => { const f = fields(e); run("logsink", () => saveLogExportAction(view.slug, { ...f, target })); }}>
          <fieldset disabled={pending} className={styles.form}>
            <Row label={t("settingsSignIn.exportSendTo")}>
              <div className={styles.radios}>
                {logsink.target === "off" ? <label className={styles.radio}><input type="radio" checked={target === "off"} onChange={() => setTarget("off")} />{t("settingsSignIn.exportOff")}</label> : null}
                <label className={styles.radio}><input type="radio" checked={target === "syslog"} onChange={() => setTarget("syslog")} />{t("settingsSignIn.exportSyslog")}</label>
                <label className={styles.radio}><input type="radio" checked={target === "file"} onChange={() => setTarget("file")} />{t("settingsSignIn.exportFile")}</label>
              </div>
            </Row>
            {target === "syslog" ? (
              <>
                <Row id="log-host" label={t("settingsSignIn.exportHost")}><input id="log-host" className={s.input} name="host" defaultValue={logsink.host} required /></Row>
                <Row id="log-port" label={t("settingsSignIn.exportPort")}><input id="log-port" className={s.input} data-size="money" name="port" inputMode="numeric" defaultValue={logsink.port} required /></Row>
                <Row id="log-transport" label={t("settingsSignIn.exportTransport")}>
                  <select id="log-transport" className={s.input} name="transport" defaultValue={logsink.transport}>
                    <option value="tls">{t("settingsSignIn.transportTls")}</option>
                    <option value="tcp">{t("settingsSignIn.transportTcp")}</option>
                    <option value="udp">{t("settingsSignIn.transportUdp")}</option>
                  </select>
                </Row>
                <Row id="log-ca" label={t("settingsSignIn.exportCa")} top help={`${t("settingsSignIn.exportFormat")}: ${t("settingsSignIn.exportFormatSyslog")}`}>
                  <textarea id="log-ca" className={s.input} name="caPem" rows={3} defaultValue={logsink.caPem} />
                </Row>
              </>
            ) : target === "file" ? (
              <Row label={t("settingsSignIn.exportFileName")} top help={t("settingsSignIn.exportFileText")}>
                <span className={s.mono} data-testid="signin-file">{logsink.fileName}</span>
              </Row>
            ) : null}
            {target !== "off" ? <Foot><button className={s.save} type="submit" data-testid="signin-save-logsink">{t("settingsSignIn.save")}</button></Foot> : null}
          </fieldset>
        </form>
        {logsink.on ? (
          <p className={styles.testRow}>
            <button className={s.soft} type="button" disabled={pending} data-testid="signin-test-record"
              onClick={() => run("logsink", () => sendTestRecordAction(view.slug), (r) => setExportTest(r.test ? { ...r.test, at: new Date().toISOString() } : null), false)}>
              {t("settingsSignIn.exportTestButton")}
            </button>
            {exportTest ? (
              <span className={exportTest.ok ? styles.ok : styles.fail}>
                {exportTest.ok ? t("settingsSignIn.exportTestOk", { at: stamp(exportTest.at) }) : t("settingsSignIn.exportTestFailed", { at: stamp(exportTest.at), detail: exportTest.detail })}
              </span>
            ) : <SignInTestLine test={logsink.test} sso={false} company={view.company} />}
          </p>
        ) : null}
        <dl className={`${s.well} ${styles.facts}`}>
          <div className={s.wellRow}>
            <dt>{t("settingsSignIn.exportLastSent")}</dt>
            <dd>{logsink.lastOkAt ? t("settingsSignIn.exportToday", { time: stamp(logsink.lastOkAt), n: logsink.sentToday }) : t("settingsSignIn.exportNever")}</dd>
          </div>
          {logsink.lastError ? <div className={s.wellRow}><dt>{t("settingsSignIn.exportError")}</dt><dd className={styles.fail}>{logsink.lastError}</dd></div> : null}
        </dl>
        <SignInNote v={v} card="logsink" />
      </SectionCard>
    </div>
  );
}
