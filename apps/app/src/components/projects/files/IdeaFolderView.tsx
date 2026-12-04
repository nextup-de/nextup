"use client";
// The Files page of an idea with its own SharePoint folder (Paper "Progress · idea · Files"; Kevin, 1 Dec 2026): the folder the folder job
// made when it was raised (case.folder), read as the person who looks (server/actions/idea-files.ts): the list or the grid with who changed
// what and how big, a search in the open folder, a folder opens in place, a file picked shows beside the list with the way to SharePoint,
// and "Add" for whoever may work on the idea (server/actions/idea-files-upload.ts). An idea without a folder keeps the page of what was
// raised with it (IdeaFilesView).
import { useEffect, useRef, useState } from "react";
import { PageHead } from "@/components/ui/elements/PageHead";
import type { FileRow, FolderAnswer } from "@/features/files/items";
import { useFormat, useT } from "@/i18n/client";
import { runUpload, uploadQueue, type UploadSteps } from "@/features/files/upload";
import { CHUNK_SIZE } from "@/features/files/upload-limits";
import { ideaFolderAction } from "@/server/actions/idea-files";
import { ideaCancelUploadAction, ideaStartUploadAction, ideaUploadAccessAction, ideaUploadChunkAction, ideaUploadSmallAction } from "@/server/actions/idea-files-upload";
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
  const [query, setQuery] = useState("");
  const [grid, setGrid] = useState(false);
  const [mayAdd, setMayAdd] = useState(false);
  const [sending, setSending] = useState<{ done: number; total: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let live = true;
    void ideaUploadAccessAction(caseId).then((a) => { if (live) setMayAdd(a.state === "ok"); }, () => undefined);
    return () => { live = false; };
  }, [caseId]);
  const steps: UploadSteps = {
    chunkSize: CHUNK_SIZE,
    small: (p, name, file) => { const form = new FormData(); form.set("name", name); form.set("file", file); return ideaUploadSmallAction(caseId, p, form); },
    start: (p, name) => ideaStartUploadAction(caseId, p, name),
    chunk: (uploadUrl, start, total, chunk) => { const form = new FormData(); form.set("uploadUrl", uploadUrl); form.set("start", String(start)); form.set("total", String(total)); form.set("chunk", chunk); return ideaUploadChunkAction(caseId, form); },
    cancel: (uploadUrl) => ideaCancelUploadAction(caseId, uploadUrl),
  };
  // One file after the other into the open folder, then the list again.
  const add = async (picked: FileList | null) => {
    const chosen = picked ? [...picked] : [];
    if (chosen.length === 0) return;
    setSending({ done: 0, total: chosen.length });
    for (let i = 0; i < chosen.length; i++) {
      const id = uploadQueue.add({ name: chosen[i].name, path: at, size: chosen[i].size });
      await runUpload(uploadQueue, id, chosen[i], steps, () => false);
      setSending({ done: i + 1, total: chosen.length });
    }
    setSending(null);
    setTick((n) => n + 1);
  };
  const all = answer !== "loading" && answer.state === "ok" ? [...answer.rows].sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name)) : [];
  const q = query.trim().toLowerCase();
  const rows = q ? all.filter((x) => x.name.toLowerCase().includes(q)) : all;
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
        <div className={files.ideaTools}>
          <input className={files.ideaSearch} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("projectFiles.searchPlaceholder")} aria-label={t("projectFiles.searchPlaceholder")} data-testid="idea-folder-search" />
          <span className={files.ideaViews} role="group">
            <button type="button" className={files.ideaView} aria-pressed={!grid} onClick={() => setGrid(false)}>{t("projectFiles.viewList")}</button>
            <button type="button" className={files.ideaView} aria-pressed={grid} onClick={() => setGrid(true)}>{t("projectFiles.viewGrid")}</button>
          </span>
          {mayAdd && <>
            <input ref={input} type="file" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} data-testid="idea-folder-input" />
            <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={() => input.current?.click()} disabled={sending !== null} data-testid="idea-folder-add">+ {t("projectFiles.ideaAdd")}</button>
          </>}
          {sending && <span className={files.ideaSending} role="status">{t("projectFiles.uploading", { done: sending.done, total: sending.total })}</span>}
        </div>
        {answer === "loading" ? <div className={states.state}><p className={states.hint}>{t("projectFiles.loading")}</p></div>
          : answer.state === "no-access" ? <div className={states.state}><h2 className={states.title}>{t("projectFiles.noAccessTitle")}</h2><p className={states.hint}>{t("projectFiles.noAccessHint")}</p></div>
          : answer.state === "offline" ? <div className={states.state}><h2 className={states.title}>{t("projectFiles.offlineBanner")}</h2><p className={states.hint}>{t("projectFiles.offlineHint")}</p>
            <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={() => setTick((n) => n + 1)}>{t("projectFiles.retry")}</button></div>
          : q && all.length > 0 && rows.length === 0 ? <div className={states.state}><p className={states.hint}>{t("projectFiles.emptyFilter")}</p></div>
          : answer.state === "not-connected" || answer.state === "empty" || rows.length === 0 ? <div className={states.state}>
            <h2 className={states.title}>{t(answer.state === "not-connected" ? "projectFiles.ideaNoneTitle" : "projectFiles.emptyFolderTitle")}</h2>
            <a className="nh-btn nh-btn-primary nh-btn-sm" href={folder} target="_blank" rel="noopener noreferrer">{t("projectFiles.openInSharePoint")} ↗</a>
          </div>
          : grid ? <div className={list.tiles} data-testid="idea-folder-grid">
            {rows.map((r) => (
              <div key={r.id} role="button" tabIndex={0} className={list.tile} data-selected={picked?.id === r.id || undefined} aria-label={r.name}
                onClick={() => (r.isFolder ? setPath([...path, r.name]) : setPicked(picked?.id === r.id ? null : r))}
                onKeyDown={(e) => { if (e.key === "Enter") { if (r.isFolder) setPath([...path, r.name]); else setPicked(r); } }}>
                <span className={list.tileIcon}><FileIcon kind={r.isFolder ? "folder" : r.kind} size={57} /></span>
                <span className={list.tileName}>{r.name}</span>
                <span className={list.tileMeta}><span>{r.isFolder ? t("projectFiles.folderCount", { count: r.childCount }) : t(kindKey(r.kind))}</span><span>{formatSize(r.size, r.isFolder)}</span></span>
              </div>
            ))}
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
