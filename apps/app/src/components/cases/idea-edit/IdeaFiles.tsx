"use client";
// The idea's attachments: folded to their count; while edited, each with its remove button, and Add file.
import { useRef } from "react";
import { useT } from "@/i18n/client";
import type { IdeaFileRef } from "@/features/ideas/edits";
import { dbl, own } from "./ideaEditing";
import { Plus, X } from "./ideaIcons";
import { FoldUnless, Head, OwnButtons } from "./IdeaPartBits";
import type { IdeaEditor } from "./useIdeaEditor";
import s from "./IdeaPage.module.css";

export function IdeaFiles({ ed }: { ed: IdeaEditor }) {
  const t = useT();
  const c = ed.content, d = ed.draft;
  const fileInput = useRef<HTMLInputElement>(null);
  const hint = t("team.ideaDoubleClick");
  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const added: IdeaFileRef[] = [...list].map((f) => ({ name: f.name, ext: (f.name.split(".").pop() || "file").slice(0, 4).toUpperCase(), meta: t("ideas.cardAttached") }));
    ed.setDraft({ ...d, files: [...d.files, ...added] });
  };
  return (
    <section className={s.sec} data-tone="files" data-open={own(ed, "files")} {...dbl(ed, "files", hint)}>
      {ed.editing("files") && <Head label={t("team.ideaAttachments")}><OwnButtons ed={ed} part="files" /></Head>}
      <FoldUnless editing={ed.editing("files")} summary={t("team.ideaAttachments")} meta={String(c.files.length)} name="idea-files">
      <div className={s.files}>
        {(ed.editing("files") ? d.files : c.files).map((f, i) => (
          <span key={f.name + i} className={s.file}>
            <span className={s.ext} data-tone={f.ext === "XLSX" || f.ext === "CSV" ? "sheet" : f.ext === "PDF" ? "pdf" : /^(PNG|JPG|JPEG|IMG)$/.test(f.ext) ? "image" : undefined}>{f.ext}</span>
            <span className={s.fileText}><span className={s.fileName}>{f.name}</span><span className={s.fileSub}>{f.meta}</span></span>
            {ed.editing("files") && <X what={f.name} onClick={() => ed.setDraft({ ...d, files: d.files.filter((_, k) => k !== i) })} />}
          </span>
        ))}
        {ed.editing("files") && <button type="button" className={s.addFile} onClick={() => fileInput.current?.click()}><Plus />{t("ideas.cardAddFile")}</button>}
        <input ref={fileInput} className={s.hidden} type="file" multiple onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      </div>
      </FoldUnless>
    </section>
  );
}
