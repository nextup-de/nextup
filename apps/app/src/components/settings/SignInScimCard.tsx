"use client";
// Sign-in card: SCIM provisioning (endpoint, token created or replaced and shown once, last request, last 7 days).
import { SecretOnce, SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import { setScimOnAction } from "@/server/actions/settings/sign-in";
import { SignInCopyRow } from "./SignInCopyRow";
import { SignInDemo } from "./SignInDemo";
import { day, stamp } from "./signInLabels";
import { SignInNote } from "./SignInNote";
import type { SignInView } from "./SignInSettings";
import { SignInStatus } from "./SignInStatus";
import type { SignInSettingsState } from "./useSignInSettings";
import s from "./settings.module.css";
import styles from "./SignInSettings.module.css";

export function SignInScimCard({ v, view }: { v: SignInSettingsState; view: SignInView }) {
  const t = useT();
  const { pending, run, setAsk, token, setToken, newToken } = v;
  const { scim } = view;
  return (
    <div data-testid="signin-scim">
      <SectionCard name="scim" title={t("settingsSignIn.scimTitle")}>
        <SignInStatus state={scim.state} toggle={!view.demo ? { card: "scim", on: scim.on, change: (on) => run("scim", () => setScimOnAction(view.slug, on)), disabled: !scim.tokenCreatedAt, pending } : null} />
        <SignInDemo demo={view.demo} />
        <dl className={`${s.well} ${styles.facts}`}>
          <SignInCopyRow label={t("settingsSignIn.scimEndpoint")} value={scim.endpoint} />
          <div className={s.wellRow}>
            <dt>{t("settingsSignIn.scimToken")}</dt>
            <dd className={styles.copyLine}>
              {scim.tokenCreatedAt ? t("settingsSignIn.scimTokenSet", { date: day(scim.tokenCreatedAt) }) : t("settingsSignIn.scimTokenNone")}
              {!view.demo ? (
                <button className={s.soft} type="button" disabled={pending} data-testid="signin-token" onClick={() => (scim.tokenCreatedAt ? setAsk("token") : newToken())}>
                  {scim.tokenCreatedAt ? t("settingsSignIn.scimReplaceToken") : t("settingsSignIn.scimCreateToken")}
                </button>
              ) : null}
            </dd>
          </div>
          <div className={s.wellRow}><dt>{t("settingsSignIn.scimLastRequest")}</dt><dd>{scim.lastRequestAt ? stamp(scim.lastRequestAt) : t("settingsSignIn.scimNever")}</dd></div>
          <div className={s.wellRow}><dt>{t("settingsSignIn.scimLast7")}</dt><dd>{t("settingsSignIn.scimCounts", { a: scim.activity.added, b: scim.activity.updated, c: scim.activity.deactivated })}</dd></div>
        </dl>
        {token ? (
          <div data-testid="signin-secret">
            <h3 className={s.subLabel}>{t("settingsSignIn.scimNewToken")}</h3>
            <SecretOnce value={token} note={t("settingsSignIn.scimShownOnce")} copyLabel={t("settingsSignIn.copy")} copiedLabel={t("settingsSignIn.copied")} testId="signin-secret-value" />
            <p className={styles.testRow}>
              <button className={s.soft} type="button" onClick={() => setToken(null)}>{t("settingsSignIn.scimDone")}</button>
            </p>
          </div>
        ) : null}
        <SignInNote v={v} card="scim" />
      </SectionCard>
    </div>
  );
}
