"use client";
// Asks before a webhook is deleted or its old secret is dropped.
import { ConfirmDialog } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import { deleteWebhookAction, dropOldSecretAction } from "@/server/actions/settings/webhooks";
import type { WebhooksState } from "./useWebhooks";

export function WebhookConfirm({ v, slug }: { v: WebhooksState; slug: string }) {
  const t = useT();
  const { editing, confirm, setConfirm, setOpen, run } = v;
  return (
    <>
      {editing && confirm === "delete" ? (
        <ConfirmDialog
          title={t("settingsWebhooks.delete")}
          text={t("settingsWebhooks.deleteConfirm")}
          confirmLabel={t("settingsWebhooks.confirm")}
          cancelLabel={t("settingsWebhooks.cancel")}
          danger
          onConfirm={() => run(() => deleteWebhookAction(slug, editing.id), () => { setConfirm(null); setOpen(null); })}
          onCancel={() => setConfirm(null)}
          testId="settings-webhooks-delete-dialog"
        />
      ) : null}
      {editing && confirm === "dropOld" ? (
        <ConfirmDialog
          title={t("settingsWebhooks.dropOld")}
          text={t("settingsWebhooks.dropOldConfirm")}
          confirmLabel={t("settingsWebhooks.confirm")}
          cancelLabel={t("settingsWebhooks.cancel")}
          danger
          onConfirm={() => run(() => dropOldSecretAction(slug, editing.id), () => { setConfirm(null); setOpen({ ...editing, secretCount: 1 }); })}
          onCancel={() => setConfirm(null)}
          testId="settings-webhooks-dropold-dialog"
        />
      ) : null}
    </>
  );
}
