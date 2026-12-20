"use client";
// Settings -> Sign-in and provisioning: six cards (personal codes, Entra, OIDC, SAML, SCIM, audit log export).
// Props in, JSX out: every change calls an action from server/actions/settings/sign-in.ts. The client secret
// and the new SCIM token are never kept after the box is closed.
// State lives in useSignInSettings; the four cards that change something are the SignIn*Card files here.
import { ConfirmDialog, SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import { setOidcOnAction, setSamlOnAction } from "@/server/actions/settings/sign-in";
import type { SignInState as State } from "./signInLabels";
import { SignInLogExportCard } from "./SignInLogExportCard";
import { SignInOidcCard } from "./SignInOidcCard";
import { SignInSamlCard } from "./SignInSamlCard";
import { SignInScimCard } from "./SignInScimCard";
import { SignInStatus } from "./SignInStatus";
import { useSignInSettings } from "./useSignInSettings";
import s from "./settings.module.css";
import styles from "./SignInSettings.module.css";

export type TestView = { at: string; ok: boolean; detail: string; name: string | null };
export type SignInView = {
  slug: string;
  company: string;
  demo: boolean;
  tested: "oidc" | "saml" | null;
  codes: { set: number; managers: number };
  entraTenantId: string | null;
  oidc: {
    state: State; on: boolean; saved: boolean; buttonText: string; issuer: string; clientId: string; scopes: string;
    hasSecret: boolean; redirectUrl: string; testHref: string; test: TestView | null;
  };
  saml: {
    state: State; on: boolean; saved: boolean; buttonText: string; metadataUrl: string; entityId: string; replyUrl: string;
    metadataHref: string; cert: { expiresAt: string; days: number; status: "ok" | "soon" | "expired" } | null;
    testHref: string; test: TestView | null;
  };
  scim: {
    state: State; on: boolean; endpoint: string; tokenCreatedAt: string | null; lastRequestAt: string | null;
    activity: { added: number; updated: number; deactivated: number };
  };
  logsink: {
    state: State; on: boolean; target: "off" | "syslog" | "file"; host: string; port: string; transport: "tls" | "tcp" | "udp";
    caPem: string; fileName: string; lastOkAt: string | null; sentToday: number; lastError: string | null; test: TestView | null;
  };
};

export function SignInSettings({ view }: { view: SignInView }) {
  const t = useT();
  const v = useSignInSettings(view);
  const { ask, setAsk, run, newToken } = v;
  const confirmBox = (card: string, title: string, text: string, go: () => void) => (
    <ConfirmDialog title={title} text={text} confirmLabel={t("settingsSignIn.confirm")} cancelLabel={t("settingsSignIn.cancel")} testId={`signin-confirm-${card}`}
      onConfirm={() => { setAsk(null); go(); }} onCancel={() => setAsk(null)} />
  );
  const { oidc, saml } = view;

  return (
    <div className={s.page}>
      <div data-testid="signin-codes">
        <SectionCard name="codes" title={t("settingsSignIn.codesTitle")} hint={t("settingsSignIn.codesText")}>
          <SignInStatus state="on" />
          <dl className={`${s.well} ${styles.facts}`}>
            <div className={s.wellRow}>
              <dt>{t("settingsSignIn.codesSecondFactor")}</dt>
              <dd>{t("settingsSignIn.codesCount", { n: view.codes.set, m: view.codes.managers })}</dd>
            </div>
          </dl>
        </SectionCard>
      </div>

      <div data-testid="signin-entra">
        <SectionCard name="entra" title={t("settingsSignIn.entraTitle")} hint={t("settingsSignIn.entraText")}>
          <SignInStatus state={view.entraTenantId ? "on" : "off"} />
          <dl className={`${s.well} ${styles.facts}`}>
            <div className={s.wellRow}>
              <dt>{t("settingsSignIn.entraTenant")}</dt>
              <dd><span className={s.mono}>{view.entraTenantId ?? t("settingsSignIn.entraNone")}</span> · {t("settingsSignIn.entraConsole")}</dd>
            </div>
          </dl>
        </SectionCard>
      </div>

      <SignInOidcCard v={v} view={view} />
      <SignInSamlCard v={v} view={view} />
      <SignInScimCard v={v} view={view} />
      <SignInLogExportCard v={v} view={view} />

      {ask === "oidc" ? confirmBox("oidc", t("settingsSignIn.oidcTitle"), t("settingsSignIn.oidcOnAsk", { button: oidc.buttonText, company: view.company }), () => run("oidc", () => setOidcOnAction(view.slug, true))) : null}
      {ask === "saml" ? confirmBox("saml", t("settingsSignIn.samlTitle"), t("settingsSignIn.samlOnAsk", { button: saml.buttonText, company: view.company }), () => run("saml", () => setSamlOnAction(view.slug, true))) : null}
      {ask === "token" ? confirmBox("scim", t("settingsSignIn.scimReplaceToken"), t("settingsSignIn.scimReplaceAsk"), newToken) : null}
    </div>
  );
}
