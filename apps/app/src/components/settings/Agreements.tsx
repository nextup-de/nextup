"use client";
// Settings -> Go-live, the Agreements card (Q9.4): what was signed outside NextUp, one row per kind with its
// record, and a small form to record it. The rule of what is needed lives in features/pilot/agreements.ts; the
// server checks the fields again and writes the audit row. The form is AgreementForm.tsx.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SectionCard } from "@/components/ui/elements";
import {
  AGREEMENT_KINDS, AGREEMENT_NAME, neededKinds, type AgreementKind, type AgreementRecord, type Agreements as AgreementsMap,
} from "@/features/pilot/agreements";
import { useFormat, useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { AgreementForm } from "./AgreementForm";
import s from "./settings.module.css";
import styles from "./Agreements.module.css";

type Props = {
  slug: string;
  agreements: AgreementsMap;
  aiOn: boolean;
  /** After a save: the page checks again, so the checklist shows the new state. */
  onSaved: () => void;
};

function needOf(kind: AgreementKind, aiOn: boolean): MessageKey {
  if (kind === "dpa") return "settingsGoLive.agreementNeedAlways";
  if (kind === "works") return "settingsGoLive.agreementNeedCouncil";
  if (kind === "aiInfo") return aiOn ? "settingsGoLive.agreementNeedAi" : "settingsGoLive.agreementNeedAiOff";
  return "settingsGoLive.agreementOptional";
}

export function Agreements({ slug, agreements, aiOn, onSaved }: Props) {
  const t = useT();
  const f = useFormat();
  const router = useRouter();
  const [editing, setEditing] = useState<AgreementKind | null>(null);
  const needed = new Set(neededKinds(agreements, aiOn));

  const state = (r: AgreementRecord | undefined) => {
    if (!r) return t("settingsGoLive.agreementNone");
    if (r.status === "signed") return t("settingsGoLive.agreementSigned", { date: f.date(r.date, "day"), signer: r.signer });
    return t(r.kind === "works" ? "settingsGoLive.agreementNoCouncil" : "settingsGoLive.agreementNotNeeded", { reason: r.reason });
  };

  return (
    <div id="agreements">
      <SectionCard name="agreements" title={t("settingsGoLive.agreementsTitle")} hint={t("settingsGoLive.agreementsLede")}>
        <ul className={styles.rows} data-testid="settings-agreements">
          {AGREEMENT_KINDS.map((kind) => {
            const r = agreements[kind];
            const missing = needed.has(kind) && r?.status !== "signed";
            return (
              <li key={kind} className={styles.row} data-testid={`settings-agreement-${kind}`} data-state={missing ? "needs" : r ? "done" : "unset"}>
                <div className={styles.head}>
                  <span className={styles.name}>{t(AGREEMENT_NAME[kind])}</span>
                  <span className={styles.need}>{t(needOf(kind, aiOn))}</span>
                </div>
                <div className={styles.value}>
                  <span data-testid={`settings-agreement-state-${kind}`}>{state(r)}</span>
                  {r ? <span className={styles.at}>{t("settingsGoLive.agreementRecordedAt", { date: f.date(r.at, "day") })}</span> : null}
                </div>
                {editing === kind ? null : (
                  <button type="button" className={s.soft} onClick={() => setEditing(kind)} data-testid={`settings-agreement-edit-${kind}`}>
                    {t(r ? "settingsGoLive.agreementChange" : "settingsGoLive.agreementRecord")}
                  </button>
                )}
                {editing === kind ? (
                  <AgreementForm slug={slug} kind={kind} record={r} onCancel={() => setEditing(null)} onDone={() => { setEditing(null); router.refresh(); onSaved(); }} />
                ) : null}
              </li>
            );
          })}
        </ul>
      </SectionCard>
    </div>
  );
}
