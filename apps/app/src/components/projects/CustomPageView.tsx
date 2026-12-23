"use client";
// A page the people of a project or an idea added from the sidebar (?page=): notes, a checklist, a table or
// a link. They edit it in place; viewers read it. Stand-in storage (projectPagesPreview.ts).
import { useWorkspace } from "@/components/workspace/contexts";
import { updatePage, type CustomPage } from "@/features/projects/sidebar";
import { useT } from "@/i18n/client";
import { PageGlyph } from "./sidebarIcons";
import { useProjectPages } from "./projectPagesPreview";
import { PageChecklist } from "./PageChecklist";
import { PageTable } from "./PageTable";
import s from "./CustomPageView.module.css";

const webUrl = (v: string) => /^https?:\/\/\S+$/i.test(v.trim());

/** `storeId`/`from`: whose pages (projectPagesPreview.ts); `editor`: added and not only a viewer. */
export function CustomPageView({ storeId, from = null, page, editor }: { storeId: string; from?: string | null; page: CustomPage; editor: boolean }) {
  const { tenant } = useWorkspace();
  const t = useT();
  const [, setPages] = useProjectPages(tenant.slug, storeId, from);
  const save = (patch: Partial<Omit<CustomPage, "id" | "kind">>) => setPages((st) => updatePage(st, page.id, patch));

  return (
    <section className={s.page} aria-label={page.title}>
      <div className={s.head}>
        <span className={s.glyph}><PageGlyph icon={page.icon} /></span>
        <h2 className={s.title}>{page.title}</h2>
        <span className={s.note}>{t("projects.pgLocal")}</span>
      </div>
      {page.kind === "page" && <Notes page={page} editor={editor} save={save} />}
      {page.kind === "checklist" && <PageChecklist page={page} editor={editor} save={save} />}
      {page.kind === "table" && <PageTable page={page} editor={editor} save={save} />}
      {page.kind === "link" && <LinkPage page={page} editor={editor} save={save} />}
    </section>
  );
}

export type PagePart = { page: CustomPage; editor: boolean; save: (patch: Partial<Omit<CustomPage, "id" | "kind">>) => void };

function Notes({ page, editor, save }: PagePart) {
  const t = useT();
  if (!editor) return page.body.trim() ? <p className={s.body}>{page.body}</p> : <p className={s.empty}>{t("projects.pgEmpty")}</p>;
  return <textarea className={s.notes} value={page.body} onChange={(e) => save({ body: e.target.value })} placeholder={t("projects.pgNotes")} aria-label={page.title} />;
}

function LinkPage({ page, editor, save }: PagePart) {
  const t = useT();
  const ok = webUrl(page.url);
  return (
    <div className={s.addRow}>
      {editor
        ? <input className={s.input} value={page.url} onChange={(e) => save({ url: e.target.value })} placeholder={t("projects.pgUrl")} aria-label={t("projects.pgUrl")} inputMode="url" />
        : <span className={ok ? s.url : s.empty}>{ok ? page.url : t("projects.pgEmpty")}</span>}
      {ok && <a className="nh-btn nh-btn-primary nh-btn-sm" href={page.url.trim()} target="_blank" rel="noreferrer noopener">{t("projects.pgOpen")}</a>}
    </div>
  );
}
