"use client";
// Sign-in card: any OpenID Connect provider (button text, issuer, client, secret, scopes, redirect URL, test).
import { SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import { saveOidcAction, setOidcOnAction } from "@/server/actions/settings/sign-in";
import { Foot, Row } from "./SettingsParts";
import { SignInCopyRow } from "./SignInCopyRow";
import { SignInDemo } from "./SignInDemo";
import { SignInNote } from "./SignInNote";
import type { SignInView } from "./SignInSettings";
import { SignInStatus } from "./SignInStatus";
import { SignInTestLine } from "./SignInTestLine";
import type { SignInSettingsState } from "./useSignInSettings";
import s from "./settings.module.css";
import styles from "./SignInSettings.module.css";

export function SignInOidcCard({ v, view }: { v: SignInSettingsState; view: SignInView }) {
  const t = useT();
  const { pending, run, fields, setAsk } = v;
  const { oidc } = view;
  return (
    <div data-testid="signin-oidc">
      <SectionCard name="oidc" title={t("settingsSignIn.oidcTitle")}>
        <SignInStatus state={oidc.state} toggle={!view.demo ? { card: "oidc", on: oidc.on, change: (on) => (on ? setAsk("oidc") : run("oidc", () => setOidcOnAction(view.slug, false))), disabled: !oidc.saved, pending } : null} />
        <SignInDemo demo={view.demo} />
        <form className={styles.form} key={`oidc-${oidc.buttonText}-${oidc.issuer}`} onSubmit={(e) => { const f = fields(e); run("oidc", () => saveOidcAction(view.slug, f)); }}>
          <fieldset disabled={view.demo || pending} className={styles.form}>
            <Row id="oidc-button" label={t("settingsSignIn.buttonText")}><input id="oidc-button" className={s.input} name="buttonText" maxLength={40} defaultValue={oidc.buttonText} required /></Row>
            <Row id="oidc-issuer" label={t("settingsSignIn.issuer")}><input id="oidc-issuer" className={s.input} name="issuer" type="url" defaultValue={oidc.issuer} required /></Row>
            <Row id="oidc-client" label={t("settingsSignIn.clientId")}><input id="oidc-client" className={s.input} name="clientId" defaultValue={oidc.clientId} required /></Row>
            <Row id="oidc-secret" label={`${t("settingsSignIn.clientSecret")} · ${oidc.hasSecret ? t("settingsSignIn.secretSet") : t("settingsSignIn.secretNotSet")}`} help={oidc.hasSecret ? t("settingsSignIn.secretKeep") : undefined}>
              <input id="oidc-secret" className={s.input} name="clientSecret" type="password" autoComplete="new-password" />
            </Row>
            <Row id="oidc-scopes" label={t("settingsSignIn.scopes")}><input id="oidc-scopes" className={s.input} name="scopes" defaultValue={oidc.scopes} /></Row>
            <Foot><button className={s.save} type="submit" data-testid="signin-save-oidc">{t("settingsSignIn.save")}</button></Foot>
          </fieldset>
        </form>
        <dl className={`${s.well} ${styles.facts}`}><SignInCopyRow label={t("settingsSignIn.redirectUrl")} value={oidc.redirectUrl} /></dl>
        {!view.demo ? (
          <p className={styles.testRow}>
            <a className={s.soft} href={oidc.testHref} target="_blank" rel="noopener">{t("settingsSignIn.testSignIn")}</a>
            <SignInTestLine test={oidc.test} sso company={view.company} />
          </p>
        ) : null}
        <SignInNote v={v} card="oidc" />
      </SectionCard>
    </div>
  );
}
