"use client";
// The Set up window's pages: the ones the draft has, the ones it will start with (each with its ⋯ menu), and a page of its own
// (SetupDialog).
import { canAddTool, hasDefaultTitle, LIMITS, TOOL_KINDS } from "@/features/projects/pages";
import { toolIcon } from "@/features/projects/page-wizard";
import type { ProjectPage } from "@/features/projects/types";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import { Glyph } from "../page/AddPageDialog";
import { toolKey, type SetupPage } from "./setupWindow";
import styles from "./SetupDialog.module.css";
import type { SetupState } from "./useSetupDialog";

export function SetupPagesSection({ s }: { s: SetupState }) {
  const t = useT();
  const { agent, there, ready, pages, setPages, naming, setNaming, menu, setMenu, change, ownKey } = s;
  const titleOf = (x: Pick<ProjectPage, "id" | "title">) => (hasDefaultTitle(x) ? t(x.title as MessageKey) : x.title);
  const nameOf = (x: SetupPage) => titleOf({ id: x.pageId ?? "", title: x.title });
  const free = ready.filter((x) => !pages.some((y) => y.key === x.key));
  // What a new page may hold, with the pages already picked counted in (a single tool stands on one page only).
  const asPage = (x: SetupPage): ProjectPage => ({ id: x.key, title: x.title, icon: x.icon, tools: x.kinds.map((kind) => ({ id: x.key + kind, kind, title: null, collapsed: false, content: null, rev: 0 })) });
  const all = [...there, ...pages.map(asPage)];
  const empty: ProjectPage = { id: "new", title: "", icon: "doc", tools: [] };
  const tools = TOOL_KINDS.filter((kind) => kind !== "agent" && canAddTool(all, empty, kind, { agent }));

  const addOwn = () => {
    if (!naming) return;
    const title = naming.title.trim();
    if (!title || !naming.kinds.length) return;
    const edit = naming.key;
    if (edit) { change(() => { setPages(pages.map((x) => (x.key === edit ? { ...x, title, icon: toolIcon[naming.kinds[0]], kinds: naming.kinds } : x))); setNaming(null); }); return; }
    const key = ownKey();
    change(() => { setPages([...pages, { key, title, icon: toolIcon[naming.kinds[0]], kinds: naming.kinds }]); setNaming(null); });
  };

  return (
    <section className={styles.section} aria-labelledby="setup-pages">
      <h3 id="setup-pages" className={styles.h3}>{t("projectDraft.setupPages")}</h3>
      <ul className={styles.chips} aria-label={t("projectDraft.setupThere")}>
        {there.map((x) => <li key={x.id} className={styles.chip}><Glyph icon={x.icon} />{titleOf(x)}</li>)}
      </ul>
      {pages.length > 0 && (
        <ul className={styles.rows}>
          {pages.map((x, i) => (
            <li key={x.key} className={styles.row} data-testid="setup-page">
              <Glyph icon={x.icon} />
              <span className={styles.name}>{nameOf(x)}</span>
              <span className={styles.tools}>{x.kinds.map((kind) => <span key={kind} className={styles.tool}>{t(toolKey(kind))}</span>)}</span>
              <span className={styles.menuWrap}>
                <button type="button" className={styles.x} aria-label={t("projectDraft.setupPageMenu", { name: nameOf(x) })} aria-haspopup="menu" aria-expanded={menu === x.key} onClick={() => setMenu(menu === x.key ? null : x.key)} data-testid="setup-page-menu">⋯</button>
                {menu === x.key && (
                  <span className={styles.menu} role="menu">
                    <button type="button" role="menuitem" className={styles.menuItem} onClick={() => { setMenu(null); setNaming({ title: nameOf(x), kinds: x.kinds, key: x.key }); }}>{t("projectDraft.setupRename")}</button>
                    <button type="button" role="menuitem" className={styles.menuItem} onClick={() => { setMenu(null); setNaming({ title: nameOf(x), kinds: x.kinds, key: x.key }); }}>{t("projectDraft.setupChangeTools")}</button>
                    <button type="button" role="menuitem" className={styles.menuItem} disabled={i === 0} onClick={() => { setMenu(null); change(() => { const next = [...pages]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; setPages(next); }); }}>{t("projectDraft.setupMoveUp")}</button>
                    <button type="button" role="menuitem" className={styles.menuItem} disabled={i === pages.length - 1} onClick={() => { setMenu(null); change(() => { const next = [...pages]; [next[i + 1], next[i]] = [next[i], next[i + 1]]; setPages(next); }); }}>{t("projectDraft.setupMoveDown")}</button>
                    <span className={styles.menuLine} role="separator" />
                    <button type="button" role="menuitem" className={styles.menuItem} data-danger="true" onClick={() => { setMenu(null); change(() => setPages(pages.filter((y) => y.key !== x.key))); }} data-testid="setup-page-remove">{t("projectDraft.setupRemovePage")}</button>
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {naming ? (
        <div className={styles.own} role="group" aria-label={t("projectDraft.setupAddPage")}>
          <input className="nh-input" value={naming.title} maxLength={LIMITS.titleMax} autoFocus placeholder={t("projectDraft.setupPageName")} aria-label={t("projectDraft.setupPageName")} onChange={(e) => setNaming({ ...naming, title: e.target.value })} />
          {/* The tools as tiles with their line, numbered in the order picked (Paper "KEEP · Set up project · popup · adding a page"). */}
          <span className={styles.tiles}>
            {tools.map((kind) => {
              const at = naming.kinds.indexOf(kind);
              return (
                <button key={kind} type="button" className={styles.tile} aria-pressed={at >= 0} onClick={() => setNaming({ ...naming, kinds: at >= 0 ? naming.kinds.filter((k) => k !== kind) : [...naming.kinds, kind] })}>
                  <strong>{t(toolKey(kind))}</strong><span>{t(toolKey(kind, true))}</span>
                  {at >= 0 && <span className={styles.order} aria-hidden="true">{at + 1}</span>}
                </button>
              );
            })}
          </span>
          {naming.kinds.length > 0 && naming.title.trim() && <span className={styles.sub}>{t("projectDraft.setupHolds", { name: naming.title.trim(), tools: naming.kinds.map((k) => t(toolKey(k))).join(t("projectDraft.setupThen")) })}</span>}
          <span className={styles.actions}>
            <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={!naming.title.trim() || !naming.kinds.length} onClick={addOwn}>{t(naming.key ? "projectDraft.setupApply" : "projects.add")}</button>
            <button type="button" className={styles.quiet} onClick={() => setNaming(null)}>{t("common.cancel")}</button>
          </span>
        </div>
      ) : there.length + pages.length < LIMITS.pages && (
        <span className={styles.chips}>
          {free.map((x) => <button key={x.key} type="button" className={styles.pick} onClick={() => change(() => setPages([...pages, x]))}>+ {nameOf(x)}</button>)}
          <button type="button" className={styles.pick} onClick={() => setNaming({ title: "", kinds: [] })}>+ {t("projectDraft.setupAddPage")}</button>
        </span>
      )}
    </section>
  );
}
