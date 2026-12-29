"use client";
import { useEffect, useState } from "react";
import { PersonFace } from "@/components/ui/elements";
import type { FileRow } from "@/features/files/items";
import { linkedSteps } from "@/features/files/view";
import type { ReducedProject } from "@/features/projects/types";
import type { T } from "@/i18n";
import { useLocale, useT } from "@/i18n/client";
import { teamOf } from "../parts";
import { useWorkspace } from "@/components/workspace/contexts";
import { FileIcon } from "@/components/files/FileIcon";
import { useFilesSource } from "./source";
import type { FilesPartProps } from "./types";
import styles from "@/components/files/Panel.module.css";

const KB = 1024;
/** "240 KB", "1.2 MB", "14 MB": the size the way the frames write it. */
export function sizeText(bytes: number, locale: string): string {
  const fmt = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: n < 10 ? 1 : 0 });
  if (bytes < KB) return `${bytes} B`;
  if (bytes < KB * KB) return `${fmt(bytes / KB)} KB`;
  if (bytes < KB * KB * KB) return `${fmt(bytes / (KB * KB))} MB`;
  return `${fmt(bytes / (KB * KB * KB))} GB`;
}

/** "10 Nov" from a Graph timestamp; empty when it has none. */
function dateText(iso: string, locale: string): string {
  const at = Date.parse(iso);
  return Number.isFinite(at) ? new Date(at).toLocaleDateString(locale, { day: "numeric", month: "short" }) : "";
}

/** "L. Brandt · 10 Nov", or only the part that is known. */
export const whoWhen = (who: string, iso: string, locale: string): string => [who, dateText(iso, locale)].filter(Boolean).join(" · ");

const INSIDE = 3;

type StripProps = { rows: FileRow[]; more: number; onSelect: (row: FileRow) => void; onMore: () => void };

/** The Inside strip: up to three files as thumbnails, and '+N' for the rest, which opens the folder. */
export function InsideStrip({ rows, more, onSelect, onMore }: StripProps) {
  const t = useT();
  return <div className={styles.inside}>
    <span className={styles.insideHead}>{t("projectFiles.inside")}</span>
    <div className={styles.thumbs}>
      {rows.map((row) => (
        <button key={row.id} type="button" className={styles.thumb} aria-label={row.name} title={row.name} onClick={() => onSelect(row)}>
          <FileIcon kind={row.kind} size={34} />
        </button>
      ))}
      {more > 0 && (
        <button type="button" className={styles.thumb} data-more="true" aria-label={t("projectFiles.openFolder")} onClick={onMore}>
          {t("projectFiles.moreInside", { count: more })}
        </button>
      )}
    </div>
  </div>;
}

const LINK_ICON = (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d="M6.8 9.2l2.4-2.4M7.6 4.6l.9-.9a2.4 2.4 0 0 1 3.4 3.4l-.9.9M8.4 11.4l-.9.9a2.4 2.4 0 0 1-3.4-3.4l.9-.9"
      fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

/** A folder's own files, for the Inside strip: read from the same place the page reads. No folder, or not read yet: no rows. */
function useRowsBelow(projectId: string, below: string | null): FileRow[] {
  const { list } = useFilesSource(projectId);
  // Keyed by the folder they belong to, so the rows of the folder selected before never show under the new one.
  const [got, setGot] = useState<{ key: string; rows: FileRow[] } | null>(null);
  useEffect(() => {
    if (below === null) return;
    let stale = false;
    const keep = (rows: FileRow[]) => { if (!stale) setGot({ key: below, rows }); };
    void list(below).then((a) => keep(a.state === "ok" ? a.rows : [])).catch(() => keep([]));
    return () => { stale = true; };
  }, [below, list]);
  return got && got.key === below ? got.rows : [];
}

/** The steps the files are linked to, each once. */
const stepsOf = (rows: readonly FileRow[], p: ReducedProject) =>
  [...new Map(rows.flatMap((row) => linkedSteps(row, p)).map((s) => [s.stepId, s])).values()];

/** "NXT-4", or "NXT-4 and 2 more". */
function linkedText(t: T, steps: readonly { key: string }[]): string {
  if (steps.length === 0) return t("projectFiles.noLinkedSteps");
  return steps.length === 1 ? steps[0].key : t("projectFiles.linkedMore", { key: steps[0].key, count: steps.length - 1 });
}

/** One line of the panel's facts. */
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className={styles.metaRow}><span className={styles.metaLabel}>{label}</span><span className={styles.metaValue}>{children}</span></div>;
}

/** What the panel describes: the selected folder's row, or the open folder's rows as loaded when nothing is selected. */
function useDescribed({ p, folder, selected, loaded, path }: FilesPartProps["state"]) {
  const t = useT();
  const locale = useLocale();
  const row: FileRow | null = selected?.isFolder ? selected : null;
  const below = useRowsBelow(p.id, row ? [...path, row.name].join("/") : null);
  if (row) {
    return {
      row, name: row.name, webUrl: row.webUrl, steps: linkedSteps(row, p),
      inside: below, count: Math.max(row.childCount, below.length),
      sub: t("projectFiles.folderMeta", { count: row.childCount, size: sizeText(row.size, locale) }),
      changed: whoWhen(row.modifiedBy, row.modifiedAt, locale), created: whoWhen(row.createdBy, row.createdAt, locale),
    };
  }
  const total = loaded.reduce((n, r) => n + r.size, 0);
  // Who changed the open folder last: its first file.
  const last = loaded[0];
  return {
    row, name: path[path.length - 1] ?? (folder?.key || t("projectFiles.sourceTitle")), webUrl: folder?.url ?? "", steps: stepsOf(loaded, p),
    inside: loaded, count: loaded.length,
    sub: t("projectFiles.folderThis", { count: loaded.length, size: sizeText(total, locale) }),
    changed: last ? whoWhen(last.modifiedBy, last.modifiedAt, locale) : "", created: "",
  };
}

/** The folder panel (frame A and the folder option of 'Files · 2 explorations'): the selected folder, or the open one when nothing is selected. */
export function FolderPanel({ state, actions }: FilesPartProps) {
  const t = useT();
  const { seed } = useWorkspace();
  const { p, editor } = state;
  const { row, name, webUrl, sub, inside, count, steps, changed, created } = useDescribed(state);
  const peek = inside.filter((r) => !r.isFolder).slice(0, INSIDE);
  const team = teamOf(p, seed.seats);

  const copy = async () => {
    try { await navigator.clipboard.writeText(webUrl); } catch { /* the browser refused the clipboard */ }
  };

  return <section className={styles.panel} aria-label={t("projectFiles.panelLabel")} data-testid="files-folder-panel">
    <div className={styles.preview}><FileIcon kind="folder" size={84} /></div>
    <div className={styles.titleBlock}>
      <h2 className={styles.name}>{name}</h2>
      <span className={styles.sub}>{sub}</span>
    </div>
    {row && <button type="button" className={styles.primary} onClick={() => actions.open(row)}>{t("projectFiles.openFolder")}</button>}
    {!row && editor && (
      <button type="button" className={styles.primary} onClick={() => actions.openDialog({ kind: "upload-menu" })}>{t("projectFiles.uploadHere")}</button>
    )}
    <div className={styles.row}>
      {editor && (
        <button type="button" className={styles.secondary} onClick={() => actions.openDialog({ kind: "request" })}>{t("projectFiles.requestFiles")}</button>
      )}
      {webUrl && <>
        <a className={styles.secondary} href={webUrl} target="_blank" rel="noopener noreferrer">{t("projectFiles.inSharePoint")} ↗</a>
        <button type="button" className={styles.secondary} data-icon="true" aria-label={t("projectFiles.copyLink")} title={t("projectFiles.copyLink")}
          onClick={() => void copy()}>
          {LINK_ICON}
        </button>
      </>}
    </div>
    {peek.length > 0 && (
      <InsideStrip rows={peek} more={count - peek.length} onSelect={actions.select} onMore={() => (row ? actions.open(row) : actions.select(null))} />
    )}
    <div className={styles.meta}>
      {changed && <Fact label={t("projectFiles.changed")}>{changed}</Fact>}
      <Fact label={t("projectFiles.linkedSteps")}>{linkedText(t, steps)}</Fact>
      {created && <Fact label={t("projectFiles.created")}>{created}</Fact>}
    </div>
    <div className={styles.team}>
      <span className={styles.faces}>
        <span className={styles.faceRow}>{team.slice(0, 3).map((m) => <PersonFace key={m.userId ?? m.name} name={m.name} size="sm" />)}</span>
        <span>{t("projectFiles.projectTeam")}</span>
      </span>
      {webUrl && <a className={styles.link} href={webUrl} target="_blank" rel="noopener noreferrer">{t("projectFiles.access")} ↗</a>}
    </div>
  </section>;
}
