"use client";
// The drawer to add or edit a webhook: address, events, on; for an existing one the secrets (rotate, drop
// the old one) and Delete.
import { PUBLIC_EVENT_TYPES } from "@nextup/contracts/public";
import { EditDrawer } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import { rotateSecretAction } from "@/server/actions/settings/webhooks";
import type { WebhooksState } from "./useWebhooks";
import { EVENT_LABEL, FORM } from "./webhookLabels";
import { WebhookSecretBox } from "./WebhookSecretBox";
import s from "./settings.module.css";
import styles from "./Webhooks.module.css";

export function WebhookDrawer({ v, slug }: { v: WebhooksState; slug: string }) {
  const t = useT();
  const { editing, setOpen, setConfirm, pending, submit, error, secret, run, setSecret } = v;
  return (
    <EditDrawer
      key={editing?.id ?? "new"}
      title={editing ? editing.host : t("settingsWebhooks.add")}
      closeLabel={t("settingsWebhooks.cancel")}
      onClose={() => setOpen(null)}
      testId="settings-webhooks-drawer"
      foot={
        <>
          {editing ? <button className={s.ghostDanger} type="button" onClick={() => setConfirm("delete")} data-testid="settings-webhooks-delete">{t("settingsWebhooks.delete")}</button> : null}
          <button className={s.soft} type="button" onClick={() => setOpen(null)}>{t("settingsWebhooks.cancel")}</button>
          <button className={s.save} type="submit" form={FORM} disabled={pending} data-testid="settings-webhooks-save">{t("settingsWebhooks.save")}</button>
        </>
      }
    >
      <form id={FORM} className={styles.form} onSubmit={submit}>
        <label className={s.field}>
          <span className={s.label}>{t("settingsWebhooks.addressLabel")}</span>
          <input className={s.input} name="url" type="url" required maxLength={2000} defaultValue={editing?.url ?? ""} autoComplete="off" data-testid="settings-webhooks-url" />
          <span className={s.help}>{t("settingsWebhooks.addressHint")}</span>
        </label>
        <fieldset className={styles.fieldset}>
          <legend className={s.label}>{t("settingsWebhooks.eventsLabel")}</legend>
          {PUBLIC_EVENT_TYPES.map((e) => (
            <label key={e} className={styles.check}>
              <input type="checkbox" name="events" value={e} defaultChecked={editing ? editing.events.includes(e) : false} />
              <span>{t(EVENT_LABEL[e])} <span className={s.mono}>{e}</span></span>
            </label>
          ))}
        </fieldset>
        <label className={s.switch}>
          <input type="checkbox" name="on" defaultChecked={editing ? editing.on : true} />
          {t("settingsWebhooks.onLabel")}
        </label>
        {error ? <p className={s.fieldError} role="alert" data-testid="settings-webhooks-error">{t(error)}</p> : null}
      </form>
      {secret ? (
        <div className={styles.secrets} data-testid="settings-webhooks-secret">
          <h3 className={s.subLabel}>{t("settingsWebhooks.secretTitle")}</h3>
          <WebhookSecretBox v={v} />
        </div>
      ) : null}
      {editing ? (
        <div className={styles.secrets}>
          <p className={s.help}>{t("settingsWebhooks.secrets", { n: editing.secretCount })}</p>
          <div className={styles.actions}>
            <button className={s.soft} type="button" disabled={pending} data-testid="settings-webhooks-rotate"
              onClick={() => run(() => rotateSecretAction(slug, editing.id), (r) => { setSecret(r.data.secret ?? null); setOpen({ ...editing, secretCount: editing.secretCount + 1 }); })}>
              {t("settingsWebhooks.rotate")}
            </button>
            {editing.secretCount > 1 ? <button className={s.soft} type="button" onClick={() => setConfirm("dropOld")} data-testid="settings-webhooks-dropold">{t("settingsWebhooks.dropOld")}</button> : null}
          </div>
        </div>
      ) : null}
    </EditDrawer>
  );
}
