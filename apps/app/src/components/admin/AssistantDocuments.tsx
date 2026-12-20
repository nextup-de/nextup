"use client";
// /admin/assistant: the documents the raise-page assistant may search.
// Client for the confirm step before a document is removed.
import { useState, useTransition } from "react";
import { LEVEL_LABEL, canUse, isLevel, type Level } from "@/features/assist/classify";
import type { AssistantView } from "@/server/admin-insight";
import { deleteDocumentAction } from "@/server/actions/assist-admin";
import { ConfirmDialog, SectionCard } from "@/components/ui/elements";
import { SearchTable } from "./SearchTable";
import { useT } from "@/i18n/client";
import c from "@/app/admin/people/console.module.css";

type Doc = NonNullable<AssistantView>["documents"][number];

const day = (d: Date) => d.toISOString().slice(0, 10);

export function AssistantDocuments({ documents, ceiling }: { documents: Doc[]; ceiling: Level }) {
  const t = useT();
  const [removing, setRemoving] = useState<Doc | null>(null);
  const [, start] = useTransition();
  const remove = () => {
    if (!removing) return;
    const form = new FormData();
    form.set("id", removing.id);
    setRemoving(null);
    start(() => deleteDocumentAction(form));
  };
  const readable = documents.filter((d) => canUse(d.classification, ceiling)).length;

  return (
    <>
      <SectionCard title={t("adminPrivacy.documents")} hint={t("adminPrivacy.documentsReadable", { readable, total: documents.length })} name="documents">
        <SearchTable
          rows={documents}
          rowKey={(d) => d.id}
          searchText={(d) => `${d.title} ${d.externalId} ${d.source} ${isLevel(d.classification) ? LEVEL_LABEL[d.classification] : d.classification}`}
          empty={t("adminPrivacy.documentsNone")}
          columns={[
            { key: "title", header: t("adminPrivacy.colTitle"), width: "minmax(0, 2fr)", render: (d) => <>{d.title} <span className={c.sub}>{d.externalId}</span></> },
            { key: "source", header: t("adminPrivacy.colSource"), render: (d) => d.source },
            {
              key: "class",
              header: t("adminPrivacy.colClass"),
              render: (d) => (
                <>
                  {isLevel(d.classification) ? LEVEL_LABEL[d.classification] : d.classification}
                  {canUse(d.classification, ceiling) ? null : <span className={c.sub}>{t("adminPrivacy.notSearched")}</span>}
                </>
              ),
            },
            { key: "updated", header: t("adminPrivacy.colUpdated"), width: "110px", render: (d) => <span className={c.nowrap}>{day(d.updatedAt)}</span> },
            {
              key: "remove",
              header: "",
              width: "100px",
              render: (d) => (
                <button type="button" className={c.btn} aria-label={t("adminPrivacy.removeNamed", { title: d.title })} onClick={() => setRemoving(d)}>
                  {t("adminPrivacy.remove")}
                </button>
              ),
            },
          ]}
        />
      </SectionCard>

      {removing ? (
        <ConfirmDialog
          title={t("adminPrivacy.removeTitle")}
          text={t("adminPrivacy.removeText", { title: removing.title })}
          confirmLabel={t("adminPrivacy.remove")}
          cancelLabel={t("adminPrivacy.cancel")}
          danger
          onConfirm={remove}
          onCancel={() => setRemoving(null)}
          testId="console-assistant-remove-dialog"
        />
      ) : null}
    </>
  );
}
