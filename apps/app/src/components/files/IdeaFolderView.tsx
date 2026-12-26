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
import {
  ideaCancelUploadAction, ideaStartUploadAction, ideaUploadAccessAction, ideaUploadChunkAction, ideaUploadSmallAction,
} from "@/server/actions/idea-files-upload";
import { FileIcon } from "./FileIcon";
import { formatSize, kindKey } from "./fileWords";
import files from "./Files.module.css";
import list from "./List.module.css";
import panel from "./Panel.module.css";
import states from "./States.module.css";

/** The steps of an upload into this idea's folder, each its own server action. */
function uploadSteps(caseId: string): UploadSteps {
  const formOf = (parts: Record<string, string | Blob>) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(parts)) form.set(key, value);
    return form;
  };
  return {
    chunkSize: CHUNK_SIZE,
    small: (path, name, file) => ideaUploadSmallAction(caseId, path, formOf({ name, file })),
    start: (path, name) => ideaStartUploadAction(caseId, path, name),
    chunk: (uploadUrl, start, total, chunk) =>
      ideaUploadChunkAction(caseId, formOf({ uploadUrl, start: String(start), total: String(total), chunk })),
    cancel: (uploadUrl) => ideaCancelUploadAction(caseId, uploadUrl),
  };
}

/** The open folder: its answer and the file picked in it. Both belong to the folder they were read for: another one (or a retry) starts from "loading". */
function useOpenFolder(caseId: string) {
  const [path, setPath] = useState<string[]>([]);
  const [tick, setTick] = useState(0);
  const at = path.join("/");
  const key = caseId + "|" + at + "|" + tick;
  const [got, setGot] = useState<{ key: string; answer: FolderAnswer } | null>(null);
  const [pick, setPick] = useState<{ key: string; row: FileRow } | null>(null);
  useEffect(() => {
    let live = true;
    const show = (answer: FolderAnswer) => { if (live) setGot({ key, answer }); };
    void ideaFolderAction(caseId, at).then(show, () => show({ state: "offline" }));
    return () => { live = false; };
  }, [caseId, at, key]);
  const answer: FolderAnswer | "loading" = got && got.key === key ? got.answer : "loading";
  return {
    path, setPath, at, answer,
    reload: () => setTick((n) => n + 1),
    picked: pick && pick.key === key ? pick.row : null,
    setPicked: (row: FileRow | null) => setPick(row ? { key, row } : null),
  };
}

/** Adding files to the open folder: whether this person may, and one file after the other, then the list again. */
function useAddFiles(caseId: string, at: string, reload: () => void) {
  const [mayAdd, setMayAdd] = useState(false);
  const [sending, setSending] = useState<{ done: number; total: number } | null>(null);
  useEffect(() => {
    let live = true;
    void ideaUploadAccessAction(caseId).then((a) => { if (live) setMayAdd(a.state === "ok"); }, () => undefined);
    return () => { live = false; };
  }, [caseId]);
  const add = async (list: FileList | null) => {
    const chosen = list ? [...list] : [];
    if (chosen.length === 0) return;
    setSending({ done: 0, total: chosen.length });
    for (let i = 0; i < chosen.length; i++) {
      const id = uploadQueue.add({ name: chosen[i].name, path: at, size: chosen[i].size });
      await runUpload(uploadQueue, id, chosen[i], uploadSteps(caseId), () => false);
      setSending({ done: i + 1, total: chosen.length });
    }
    setSending(null);
    reload();
  };
  return { mayAdd, sending, add };
}

/** Folders first, then by name. */
const inOrder = (answer: FolderAnswer | "loading"): FileRow[] => answer !== "loading" && answer.state === "ok"
  ? [...answer.rows].sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name))
  : [];

/** Who changed a file and on which day. */
function useChanged() {
  const fmt = useFormat();
  return (row: FileRow) => {
    const day = new Date(row.modifiedAt);
    return [row.modifiedBy, Number.isNaN(day.getTime()) ? "" : fmt.date(day, "dayMonth")].filter(Boolean).join(" · ");
  };
}

function useKindText() {
  const t = useT();
  return (row: FileRow) => (row.isFolder ? t("projectFiles.folderCount", { count: row.childCount }) : t(kindKey(row.kind)));
}

/** From the idea's folder down to the open one; each step is a way back. */
function Crumbs({ path, setPath }: { path: string[]; setPath: (path: string[]) => void }) {
  const t = useT();
  return <nav className={files.ideaCrumbs} aria-label={t("projectFiles.ideaCrumbs")}>
    <button type="button" className={files.ideaCrumb} onClick={() => setPath([])} aria-current={path.length === 0 ? "page" : undefined}>
      {t("projectFiles.ideaFolderReady")}
    </button>
    {path.map((seg, i) => <span key={i}>
      <span aria-hidden="true"> › </span>
      <button type="button" className={files.ideaCrumb} onClick={() => setPath(path.slice(0, i + 1))}
        aria-current={i === path.length - 1 ? "page" : undefined}>{seg}</button>
    </span>)}
  </nav>;
}

/** The search, list or grid, and "Add" with how far a running upload is. */
function Tools({ query, setQuery, grid, setGrid, upload: { mayAdd, sending, add } }: {
  query: string; setQuery: (query: string) => void; grid: boolean; setGrid: (grid: boolean) => void; upload: ReturnType<typeof useAddFiles>;
}) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  return <div className={files.ideaTools}>
    <input className={files.ideaSearch} type="search" value={query} onChange={(e) => setQuery(e.target.value)}
      placeholder={t("projectFiles.searchPlaceholder")} aria-label={t("projectFiles.searchPlaceholder")} data-testid="idea-folder-search" />
    <span className={files.ideaViews} role="group">
      <button type="button" className={files.ideaView} aria-pressed={!grid} onClick={() => setGrid(false)}>{t("projectFiles.viewList")}</button>
      <button type="button" className={files.ideaView} aria-pressed={grid} onClick={() => setGrid(true)}>{t("projectFiles.viewGrid")}</button>
    </span>
    {mayAdd && <>
      <input ref={input} type="file" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} data-testid="idea-folder-input" />
      <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={() => input.current?.click()} disabled={sending !== null}
        data-testid="idea-folder-add">+ {t("projectFiles.ideaAdd")}</button>
    </>}
    {sending && <span className={files.ideaSending} role="status">
      {t("projectFiles.uploading", { done: sending.done, total: sending.total })}
    </span>}
  </div>;
}

function StateBox({ title, hint, children }: { title?: string; hint?: string; children?: React.ReactNode }) {
  return <div className={states.state}>
    {title && <h2 className={states.title}>{title}</h2>}
    {hint && <p className={states.hint}>{hint}</p>}
    {children}
  </div>;
}

/** What stands in place of the list when there is nothing to list; null when there is. */
function useNothingToList(answer: FolderAnswer | "loading", shown: number, filteredOut: boolean, folder: string, reload: () => void) {
  const t = useT();
  if (answer === "loading") return <StateBox hint={t("projectFiles.loading")} />;
  if (answer.state === "no-access") return <StateBox title={t("projectFiles.noAccessTitle")} hint={t("projectFiles.noAccessHint")} />;
  if (answer.state === "offline") {
    return <StateBox title={t("projectFiles.offlineBanner")} hint={t("projectFiles.offlineHint")}>
      <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={reload}>{t("projectFiles.retry")}</button>
    </StateBox>;
  }
  if (filteredOut) return <StateBox hint={t("projectFiles.emptyFilter")} />;
  if (shown > 0) return null;
  return <StateBox title={t(answer.state === "not-connected" ? "projectFiles.ideaNoneTitle" : "projectFiles.emptyFolderTitle")}>
    <a className="nh-btn nh-btn-primary nh-btn-sm" href={folder} target="_blank" rel="noopener noreferrer">{t("projectFiles.openInSharePoint")} ↗</a>
  </StateBox>;
}

/** A folder opens in place; a file is picked, and a click on the picked one lets it go. */
type RowsProps = { rows: FileRow[]; picked: FileRow | null; setPicked: (row: FileRow | null) => void; openFolder: (name: string) => void };
const onRow = ({ picked, setPicked, openFolder }: RowsProps, row: FileRow) => ({
  click: () => (row.isFolder ? openFolder(row.name) : setPicked(picked?.id === row.id ? null : row)),
  enter: () => (row.isFolder ? openFolder(row.name) : setPicked(row)),
});

function Tiles(props: RowsProps) {
  const kindText = useKindText();
  return <div className={list.tiles} data-testid="idea-folder-grid">
    {props.rows.map((r) => (
      <div key={r.id} role="button" tabIndex={0} className={list.tile} data-selected={props.picked?.id === r.id || undefined} aria-label={r.name}
        onClick={onRow(props, r).click} onKeyDown={(e) => { if (e.key === "Enter") onRow(props, r).enter(); }}>
        <span className={list.tileIcon}><FileIcon kind={r.isFolder ? "folder" : r.kind} size={57} /></span>
        <span className={list.tileName}>{r.name}</span>
        <span className={list.tileMeta}><span>{kindText(r)}</span><span>{formatSize(r.size, r.isFolder)}</span></span>
      </div>
    ))}
  </div>;
}

function Table(props: RowsProps) {
  const t = useT();
  const kindText = useKindText();
  const changed = useChanged();
  return <div className={list.listWrap}>
    <table className={list.table}>
      <thead><tr>
        <th scope="col">{t("projectFiles.colName")}</th>
        <th scope="col">{t("projectFiles.colChanged")}</th>
        <th scope="col">{t("projectFiles.colSize")}</th>
      </tr></thead>
      <tbody>{props.rows.map((r) => (
        <tr key={r.id} tabIndex={0} className={list.row} data-selected={props.picked?.id === r.id || undefined} data-testid="idea-folder-row"
          onClick={onRow(props, r).click}
          onKeyDown={(e) => { if (e.key === "Enter") onRow(props, r).enter(); if (e.key === "Escape") props.setPicked(null); }}>
          <td className={list.nameCell}><span className={list.nameInner}>
            <FileIcon kind={r.isFolder ? "folder" : r.kind} size={30} />
            <span className={list.nameText}>
              <span className={list.name}>{r.name}</span>
              <span className={list.kind}>{kindText(r)}</span>
            </span>
          </span></td>
          <td>{changed(r)}</td>
          <td>{formatSize(r.size, r.isFolder)}</td>
        </tr>
      ))}</tbody>
    </table>
  </div>;
}

/** Beside the list: the picked file, or the open folder with how much is in it; both with the way to SharePoint. */
function SidePanel({ picked, path, count, folder }: { picked: FileRow | null; path: string[]; count: number; folder: string }) {
  const t = useT();
  const changed = useChanged();
  return <aside className={files.side}>
    <section className={panel.panel} aria-label={t("projectFiles.panelLabel")}>
      <div className={panel.preview}><FileIcon kind={picked ? picked.kind : "folder"} size={84} /></div>
      <div className={panel.titleBlock}>
        <h2 className={panel.name}>{picked?.name ?? path.at(-1) ?? t("projectFiles.ideaFolderReady")}</h2>
        <span className={panel.sub}>
          {picked ? [t(kindKey(picked.kind)), formatSize(picked.size)].join(" · ") : t("projectFiles.ideaFolderSub", { count })}
        </span>
      </div>
      {picked && <p className={panel.note}>{changed(picked)}</p>}
      <a className="nh-btn nh-btn-ghost nh-btn-sm" href={picked ? picked.webUrl : folder} target="_blank" rel="noopener noreferrer"
        data-testid="idea-folder-open">{t("projectFiles.openInSharePoint")} ↗</a>
    </section>
  </aside>;
}

export function IdeaFolderView({ caseId, folder }: { caseId: string; folder: string }) {
  const t = useT();
  const { path, setPath, at, answer, reload, picked, setPicked } = useOpenFolder(caseId);
  const upload = useAddFiles(caseId, at, reload);
  const [query, setQuery] = useState("");
  const [grid, setGrid] = useState(false);
  const all = inOrder(answer);
  const q = query.trim().toLowerCase();
  const rows = q ? all.filter((x) => x.name.toLowerCase().includes(q)) : all;
  const nothing = useNothingToList(answer, rows.length, all.length > 0 && rows.length === 0, folder, reload);
  const Rows = grid ? Tiles : Table;

  return <div className={files.ideaPage}>
    <PageHead title={t("projectFiles.title")} />
    <div className={files.files} data-testid="idea-folder-view">
      <section className={files.list} aria-label={t("projectFiles.ideaPageLabel")}>
        <Crumbs path={path} setPath={setPath} />
        <Tools query={query} setQuery={setQuery} grid={grid} setGrid={setGrid} upload={upload} />
        {nothing ?? <Rows rows={rows} picked={picked} setPicked={setPicked} openFolder={(name) => setPath([...path, name])} />}
      </section>
      <SidePanel picked={picked} path={path} count={rows.length} folder={folder} />
    </div>
  </div>;
}
