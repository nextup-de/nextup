"use client";
// Sign-in card: SAML (button text, the IdP metadata by URL or file, our details, the certificate, test).
import { SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import { refreshSamlMetadataAction, saveSamlAction, setSamlOnAction } from "@/server/actions/settings/sign-in";
import { Foot, Row } from "./SettingsParts";
import { SignInCopyRow } from "./SignInCopyRow";
import { SignInDemo } from "./SignInDemo";
import { day } from "./signInLabels";
import { SignInNote } from "./SignInNote";
import type { SignInView } from "./SignInSettings";
import { SignInStatus } from "./SignInStatus";
import { SignInTestLine } from "./SignInTestLine";
import type { SignInSettingsState } from "./useSignInSettings";
import s from "./settings.module.css";
import styles from "./SignInSettings.module.css";

export function SignInSamlCard({ v, view }: { v: SignInSettingsState; view: SignInView }) {
  const t = useT();
  const { pending, run, fields, setAsk, samlSource, setSamlSource, samlXml, setSamlXml } = v;
  const { saml } = view;
  const certDays = saml.cert ? Math.abs(saml.cert.days) : 0;
  return (
    <div data-testid="signin-saml">
      <SectionCard name="saml" title={t("settingsSignIn.samlTitle")}>
        <SignInStatus state={saml.state} toggle={!view.demo ? { card: "saml", on: saml.on, change: (on) => (on ? setAsk("saml") : run("saml", () => setSamlOnAction(view.slug, false))), disabled: !saml.saved, pending } : null} />
        <SignInDemo demo={view.demo} />
        <form className={styles.form} key={`saml-${saml.buttonText}-${saml.metadataUrl}`} onSubmit={(e) => { const f = fields(e); run("saml", () => saveSamlAction(view.slug, { ...f, source: samlSource, metadataXml: samlXml })); }}>
          <fieldset disabled={view.demo || pending} className={styles.form}>
            <Row id="saml-button" label={t("settingsSignIn.buttonText")}><input id="saml-button" className={s.input} name="buttonText" maxLength={40} defaultValue={saml.buttonText} required /></Row>
            <Row label={t("settingsSignIn.idpMetadata")} top>
              <div className={styles.radios}>
                {saml.saved ? <label className={styles.radio}><input type="radio" checked={samlSource === "keep"} onChange={() => setSamlSource("keep")} />{t("settingsSignIn.metadataKeep")}</label> : null}
                <label className={styles.radio}><input type="radio" checked={samlSource === "url"} onChange={() => setSamlSource("url")} />{t("settingsSignIn.metadataUrl")}</label>
                <label className={styles.radio}><input type="radio" checked={samlSource === "file"} onChange={() => setSamlSource("file")} />{t("settingsSignIn.metadataFile")}</label>
              </div>
              {samlSource === "url" ? <input className={s.input} name="metadataUrl" type="url" aria-label={t("settingsSignIn.metadataUrl")} defaultValue={saml.metadataUrl} required /> : null}
              {samlSource === "file" ? (
                <input className={s.input} type="file" accept=".xml,text/xml,application/xml" aria-label={t("settingsSignIn.metadataFile")}
                  onChange={(e) => { const file = e.currentTarget.files?.[0]; if (file) void file.text().then(setSamlXml); }} />
              ) : null}
            </Row>
            <Foot><button className={s.save} type="submit" data-testid="signin-save-saml">{t("settingsSignIn.save")}</button></Foot>
          </fieldset>
        </form>
        <dl className={`${s.well} ${styles.facts}`}>
          <SignInCopyRow label={t("settingsSignIn.entityId")} value={saml.entityId} />
          <SignInCopyRow label={t("settingsSignIn.replyUrl")} value={saml.replyUrl} />
          <div className={s.wellRow}>
            <dt>{t("settingsSignIn.ourDetails")}</dt>
            <dd><a className={styles.link} href={saml.metadataHref} download>{t("settingsSignIn.spMetadata")}</a></dd>
          </div>
          <div className={s.wellRow}>
            <dt>{t("settingsSignIn.certificate")}</dt>
            <dd className={styles.copyLine} data-testid="signin-cert">
              {saml.cert ? (
                <span className={saml.cert.status === "expired" ? styles.fail : saml.cert.status === "soon" ? styles.needsYou : undefined}>
                  {saml.cert.status === "expired"
                    ? t("settingsSignIn.certExpired", { date: day(saml.cert.expiresAt) })
                    : t(saml.cert.status === "soon" ? "settingsSignIn.certSoon" : "settingsSignIn.certOk", { date: day(saml.cert.expiresAt), n: certDays })}
                </span>
              ) : t("settingsSignIn.certNone")}
              {saml.saved && saml.metadataUrl && !view.demo ? (
                <button className={s.soft} type="button" disabled={pending} data-testid="signin-refresh" onClick={() => run("saml", () => refreshSamlMetadataAction(view.slug))}>{t("settingsSignIn.refreshMetadata")}</button>
              ) : null}
            </dd>
          </div>
        </dl>
        {!view.demo ? (
          <p className={styles.testRow}>
            <a className={s.soft} href={saml.testHref} target="_blank" rel="noopener">{t("settingsSignIn.testSignIn")}</a>
            <SignInTestLine test={saml.test} sso company={view.company} />
          </p>
        ) : null}
        <SignInNote v={v} card="saml" />
      </SectionCard>
    </div>
  );
}
