"use client";
// The Files page of an idea with its own SharePoint folder (Paper "Progress · idea · Files"; Kevin, 1 Dec 2026): the folder the folder job
// made when it was raised (case.folder), read as the person who looks (server/actions/idea-files.ts). The project's Files page, read only:
// the list with who changed what and how big, a folder opens in place, a file picked shows beside the list with the way to SharePoint.
// Adding files happens in SharePoint for now. An idea without a folder keeps the page of what was raised with it (IdeaFilesView).
import { useEffect, useState } from "react";
import { PageHead } from "@/components/ui/elements/PageHead";
import type { FileRow, FolderAnswer } from "@/features/files/items";
import { useFormat, useT } from "@/i18n/client";
import { ideaFolderAction } from "@/server/actions/idea-files";
import { FileIcon } from "./FileIcon";
import { formatSize, kindKey } from "./FileList";
import files from "./Files.module.css";
import list from "./List.module.css";
import panel from "./Panel.module.css";
import states from "./States.module.css";

export function IdeaFolderView({ caseId, folder }: { caseId: string; folder: string }) {
  const t = useT();
  const fmt = useFormat();
  const [path, setPath] = useState<string[]>([]);
  const [tick, setTick] = useState(0);
  const at = path.join("/");
  // The answer and the picked file belong to the folder they were read for: another folder (or a retry) starts from "loading".
  const key = caseId + "|" + at + "|" + tick;
  const [got, setGot] = useState<{ key: string; answer: FolderAnswer } | null>(null);
  const [pick, setPick] = useState<{ key: string; row: FileRow } | null>(null);
  const answer: FolderAnswer | "loading" = got && got.key === key ? got.answer : "loading";
  const picked = pick && pick.key === key ? pick.row : null;
  const setPicked = (row: FileRow | null) => setPick(row ? { key, row } : null);
  useEffect(() => {
    let live = true;
    void ideaFolderAction(caseId, at).then((a) => { if (live) setGot({ key, answer: a }); }, () => { if (live) setGot({ key, answer: { state: "offline" } }); });
    return () => { live = false; };
  }, [caseId, at, key]);
  const rows = answer !== "loading" && answer.state === "ok" ? [...answer.rows].sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name)) : [];
  const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : fmt.date(d, "dayMonth"); };

  return <div className={files.ideaPage}>
    <PageHead title={t("projectFiles.title")} />
    <div className={files.files} data-testid="idea-folder-view">
      <section className={files.list} aria-label={t("projectFiles.ideaPageLabel")}>
        <nav className={files.ideaCrumbs} aria-label={t("projectFiles.ideaCrumbs")}>
          <button type="button" className={files.ideaCrumb} onClick={() => setPath([])} aria-current={path.length === 0 ? "page" : undefined}>{t("projectFiles.ideaFolderReady")}</button>
          {path.map((seg, i) => <span key={i}><span aria-hidden="true"> › </span>
            <button type="button" className={files.ideaCrumb} onClick={() => setPath(path.slice(0, i + 1))} aria-current={i === path.length - 1 ? "page" : undefined}>{seg}</button></span>)}
        </nav>
        {answer === "loading" ? <div className={states.state}><p className={states.hint}>{t("projectFiles.loading")}</p></div>
          : answer.state === "no-access" ? <div className={states.state}><h2 className={states.title}>{t("projectFiles.noAccessTitle")}</h2><p className={states.hint}>{t("projectFiles.noAccessHint")}</p></div>
          : answer.state === "offline" ? <div className={states.state}><h2 className={states.title}>{t("projectFiles.offlineBanner")}</h2><p className={states.hint}>{t("projectFiles.offlineHint")}</p>
            <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={() => setTick((n) => n + 1)}>{t("projectFiles.retry")}</button></div>
          : answer.state === "not-connected" || answer.state === "empty" || rows.length === 0 ? <div className={states.state}>
            <h2 className={states.title}>{t(answer.state === "not-connected" ? "projectFiles.ideaNoneTitle" : "projectFiles.emptyFolderTitle")}</h2>
            <a className="nh-btn nh-btn-primary nh-btn-sm" href={folder} target="_blank" rel="noopener noreferrer">{t("projectFiles.openInSharePoint")} ↗</a>
          </div>
          : <div className={list.listWrap}>
            <table className={list.table}>
              <thead><tr>
                <th scope="col">{t("projectFiles.colName")}</th>
                <th scope="col">{t("projectFiles.colChanged")}</th>
                <th scope="col">{t("projectFiles.colSize")}</th>
              </tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id} tabIndex={0} className={list.row} data-selected={picked?.id === r.id || undefined} data-testid="idea-folder-row"
                  onClick={() => (r.isFolder ? setPath([...path, r.name]) : setPicked(picked?.id === r.id ? null : r))}
                  onKeyDown={(e) => { if (e.key === "Enter") { if (r.isFolder) setPath([...path, r.name]); else setPicked(r); } if (e.key === "Escape") setPicked(null); }}>
                  <td className={list.nameCell}><span className={list.nameInner}>
                    <FileIcon kind={r.isFolder ? "folder" : r.kind} size={30} />
                    <span className={list.nameText}>
                      <span className={list.name}>{r.name}</span>
                      <span className={list.kind}>{r.isFolder ? t("projectFiles.folderCount", { count: r.childCount }) : t(kindKey(r.kind))}</span>
                    </span>
                  </span></td>
                  <td>{[r.modifiedBy, when(r.modifiedAt)].filter(Boolean).join(" · ")}</td>
                  <td>{formatSize(r.size, r.isFolder)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>}
      </section>
      <aside className={files.side}>
        <section className={panel.panel} aria-label={t("projectFiles.panelLabel")}>
          <div className={panel.preview}><FileIcon kind={picked ? picked.kind : "folder"} size={84} /></div>
          <div className={panel.titleBlock}>
            <h2 className={panel.name}>{picked ? picked.name : path.length ? path[path.length - 1] : t("projectFiles.ideaFolderReady")}</h2>
            <span className={panel.sub}>{picked ? [t(kindKey(picked.kind)), formatSize(picked.size)].join(" · ") : t("projectFiles.ideaFolderSub", { count: rows.length })}</span>
          </div>
          {picked && <p className={panel.note}>{[picked.modifiedBy, when(picked.modifiedAt)].filter(Boolean).join(" · ")}</p>}
          <a className="nh-btn nh-btn-ghost nh-btn-sm" href={picked ? picked.webUrl : folder} target="_blank" rel="noopener noreferrer" data-testid="idea-folder-open">{t("projectFiles.openInSharePoint")} ↗</a>
        </section>
      </aside>
    </div>
  </div>;
}
