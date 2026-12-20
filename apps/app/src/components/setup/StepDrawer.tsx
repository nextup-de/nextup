"use client";
import { useT } from "@/i18n/client";
import settings from "@/components/settings/settings.module.css";
import { EditDrawer } from "@/components/ui/elements";
import s from "./Setup.module.css";

/** A step's add or edit form, in a panel from the right: Cancel and the form's submit sit in its foot. */
export function StepDrawer({ title, formId, submitLabel, disabled, onClose, testId, submitTestId, children }: {
  title: string; formId: string; submitLabel: string; disabled: boolean; onClose: () => void; testId: string; submitTestId: string; children: React.ReactNode;
}) {
  const t = useT();
  return (
    <EditDrawer title={title} closeLabel={t("settingsOrg.close")} onClose={onClose} testId={testId}
      foot={(
        <>
          <button type="button" className={s.secondary} onClick={onClose}>{t("settingsOrg.cancel")}</button>
          <button type="submit" form={formId} className={settings.save} disabled={disabled} data-testid={submitTestId}>{submitLabel}</button>
        </>
      )}>
      {children}
    </EditDrawer>
  );
}
