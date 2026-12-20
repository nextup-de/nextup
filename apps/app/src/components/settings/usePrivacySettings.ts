"use client";
// State of the Data and privacy page: the retention form and its errors, the shortening question, the report
// screenshots switch, the export list and the "mark delivered" dialog, with the actions that change them.
import { useState, useTransition } from "react";
import { fromRules, needsConfirm, shortened, toRuleInput, formErrors, type FormErrorKey, type PrivacyForm } from "@/features/privacy/privacy-form";
import type { RetentionKind } from "@/features/privacy/retention";
import { useT } from "@/i18n/client";
import { requestExport, listExportsAction, markExportDelivered } from "@/server/actions/privacy-export";
import {
  previewRetention, saveRetentionAction, saveScreenshotsAction, type PrivacyPageData, type SaveResult,
} from "@/server/actions/settings/privacy";

export type PrivacyState = ReturnType<typeof usePrivacySettings>;

export function usePrivacySettings(slug: string, data: PrivacyPageData) {
  const t = useT();
  const [saved, setSaved] = useState(data.rules);
  const [form, setForm] = useState<PrivacyForm>(() => fromRules(data.rules));
  const [errors, setErrors] = useState<Partial<Record<RetentionKind, FormErrorKey>>>({});
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirm, setConfirm] = useState<{ kind: RetentionKind; n: number }[] | null>(null);
  const [shots, setShots] = useState(data.reportScreenshots);
  const [shotStatus, setShotStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [exports, setExports] = useState(data.exports);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [marking, setMarking] = useState<{ id: string; note: string; error: string | null } | null>(null);
  const [pending, start] = useTransition();

  const failure = (r: Extract<SaveResult, { ok: false }>) =>
    r.error === "forbidden" ? t("settingsPrivacy.errorForbidden") : r.error === "auditFailed" ? t("settingsPrivacy.errorAuditFailed") : t("settingsPrivacy.errorInvalid");

  function commit() {
    const input = toRuleInput(form);
    start(async () => {
      const r = await saveRetentionAction(slug, input);
      setConfirm(null);
      if (r.ok) {
        setSaved(input);
        setStatus({ text: t("settingsPrivacy.saved") });
      } else {
        if (r.fields) setErrors(r.fields);
        setStatus({ text: failure(r), error: true });
      }
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    const input = toRuleInput(form);
    const found = formErrors(input);
    setErrors(found);
    if (Object.keys(found).length) return setStatus({ text: t("settingsPrivacy.errorInvalid"), error: true });
    if (!needsConfirm(saved, input)) return commit();
    start(async () => {
      const kinds = shortened(saved, input);
      const counts = await Promise.all(kinds.map(async (kind) => ({ kind, n: (await previewRetention(slug, kind, input[kind])) ?? 0 })));
      setConfirm(counts);
    });
  }

  function toggleShots(on: boolean) {
    setShots(on);
    setShotStatus(null);
    start(async () => {
      const r = await saveScreenshotsAction(slug, on);
      if (r.ok) setShotStatus({ text: t("settingsPrivacy.saved") });
      else {
        setShots(!on);
        setShotStatus({ text: failure(r), error: true });
      }
    });
  }

  function exportCompany() {
    setExportStatus(null);
    start(async () => {
      const r = await requestExport(slug, { kind: "company", deliverTo: "admin" });
      if (!r.ok) setExportStatus(r.error || t("settingsPrivacy.errorExport"));
      const list = await listExportsAction(slug);
      if (list) setExports(list);
    });
  }

  function markDelivered() {
    if (!marking) return;
    const { id, note } = marking;
    start(async () => {
      const r = await markExportDelivered(slug, id, note);
      if (!r.ok) { setMarking({ id, note, error: r.error }); return; }
      setMarking(null);
      const list = await listExportsAction(slug);
      if (list) setExports(list);
    });
  }

  return {
    form, setForm, errors, status, confirm, setConfirm, shots, shotStatus, exports, exportStatus, marking, setMarking, pending,
    commit, submit, toggleShots, exportCompany, markDelivered,
  };
}
