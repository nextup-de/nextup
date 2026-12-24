"use client";
// The Set up window's pages: the ones the draft has, the ones it will start with (each with its ⋯ menu), and a page of its own
// (SetupDialog).
import { canAddTool, hasDefaultTitle, LIMITS, TOOL_KINDS } from "@/features/projects/pages";
import { toolIcon } from "@/features/projects/page-wizard";
import type { ProjectPage, ToolKind } from "@/features/projects/types";
import type { MessageKey, T } from "@/i18n";
import { useT } from "@/i18n/client";
import { Glyph } from "../page/Glyph";
import { toolKey, type SetupPage } from "./setupWindow";
import styles from "./SetupDialog.module.css";
import type { SetupState } from "./useSetupDialog";

/** A page's name as the draft shows it: its own, or a default one in the reader's language. */
const titleOf = (t: T, x: Pick<ProjectPage, "id" | "title">): string => (hasDefaultTitle(x) ? t(x.title as MessageKey) : x.title);
const nameOf = (t: T, x: SetupPage): string => titleOf(t, { id: x.pageId ?? "", title: x.title });

/** A picked page as the page rules read one (canAddTool). */
const asPage = (x: SetupPage): ProjectPage => ({
  id: x.key, title: x.title, icon: x.icon,
  tools: x.kinds.map((kind) => ({ id: x.key + kind, kind, title: null, collapsed: false, content: null, rev: 0 })),
});
const EMPTY_PAGE: ProjectPage = { id: "new", title: "", icon: "doc", tools: [] };

/** The list with the page at `i` and the one at `j` in each other's place. */
function swapped(pages: readonly SetupPage[], i: number, j: number): SetupPage[] {
  const next = [...pages];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** The ⋯ menu of one picked page: rename, other tools, up, down, remove. */
function PageMenu({ s, page, index }: { s: SetupState; page: SetupPage; index: number }) {
  const t = useT();
  const { pages, setPages, setNaming, setMenu, change } = s;
  const choose = (go: () => void) => () => { setMenu(null); go(); };
  // Rename and Change tools open the same form: the page's name and its tools.
  const edit = choose(() => setNaming({ title: nameOf(t, page), kinds: page.kinds, key: page.key }));
  const move = (to: number) => choose(() => change(() => setPages(swapped(pages, index, to))));
  const remove = choose(() => change(() => setPages(pages.filter((y) => y.key !== page.key))));
  const item = { type: "button", role: "menuitem", className: styles.menuItem } as const;
  return (
    <span className={styles.menu} role="menu">
      <button {...item} onClick={edit}>{t("projectDraft.setupRename")}</button>
      <button {...item} onClick={edit}>{t("projectDraft.setupChangeTools")}</button>
      <button {...item} disabled={index === 0} onClick={move(index - 1)}>{t("projectDraft.setupMoveUp")}</button>
      <button {...item} disabled={index === pages.length - 1} onClick={move(index + 1)}>{t("projectDraft.setupMoveDown")}</button>
      <span className={styles.menuLine} role="separator" />
      <button {...item} data-danger="true" onClick={remove} data-testid="setup-page-remove">{t("projectDraft.setupRemovePage")}</button>
    </span>
  );
}

/** One page the draft will start with: its name, its tools and the ⋯ menu. */
function PageRow({ s, page, index }: { s: SetupState; page: SetupPage; index: number }) {
  const t = useT();
  const { menu, setMenu } = s;
  const open = menu === page.key;
  const name = nameOf(t, page);
  return (
    <li className={styles.row} data-testid="setup-page">
      <Glyph icon={page.icon} />
      <span className={styles.name}>{name}</span>
      <span className={styles.tools}>{page.kinds.map((kind) => <span key={kind} className={styles.tool}>{t(toolKey(kind))}</span>)}</span>
      <span className={styles.menuWrap}>
        <button type="button" className={styles.x} aria-label={t("projectDraft.setupPageMenu", { name })} aria-haspopup="menu" aria-expanded={open}
          onClick={() => setMenu(open ? null : page.key)} data-testid="setup-page-menu">⋯</button>
        {open && <PageMenu s={s} page={page} index={index} />}
      </span>
    </li>
  );
}

type Naming = NonNullable<SetupState["naming"]>;

/** The page being written: its name, and its tools as tiles. What is typed is held by useSetupDialog. */
function PageForm({ s, naming }: { s: SetupState; naming: Naming }) {
  const t = useT();
  const { agent, there, pages, setPages, setNaming, change, ownKey } = s;
  const { kinds, key: editing } = naming;
  const title = naming.title.trim();
  const ready = title !== "" && kinds.length > 0;
  // What a new page may hold, with the pages already picked counted in (a single tool stands on one page only).
  const all = [...there, ...pages.map(asPage)];
  const tools = TOOL_KINDS.filter((kind) => kind !== "agent" && canAddTool(all, EMPTY_PAGE, kind, { agent }));

  const toggle = (kind: ToolKind) => setNaming({ ...naming, kinds: kinds.includes(kind) ? kinds.filter((k) => k !== kind) : [...kinds, kind] });
  const save = () => {
    if (!ready) return;
    const written = { title, icon: toolIcon[kinds[0]], kinds };
    const next = editing ? pages.map((x) => (x.key === editing ? { ...x, ...written } : x)) : [...pages, { key: ownKey(), ...written }];
    change(() => { setPages(next); setNaming(null); });
  };
  const holds = () => t("projectDraft.setupHolds", { name: title, tools: kinds.map((k) => t(toolKey(k))).join(t("projectDraft.setupThen")) });

  return (
    <div className={styles.own} role="group" aria-label={t("projectDraft.setupAddPage")}>
      <input className="nh-input" value={naming.title} maxLength={LIMITS.titleMax} autoFocus placeholder={t("projectDraft.setupPageName")}
        aria-label={t("projectDraft.setupPageName")} onChange={(e) => setNaming({ ...naming, title: e.target.value })} />
      {/* The tools as tiles with their line, numbered in the order picked (Paper "KEEP · Set up project · popup · adding a page"). */}
      <span className={styles.tiles}>
        {tools.map((kind) => {
          const at = kinds.indexOf(kind);
          return (
            <button key={kind} type="button" className={styles.tile} aria-pressed={at >= 0} onClick={() => toggle(kind)}>
              <strong>{t(toolKey(kind))}</strong><span>{t(toolKey(kind, true))}</span>
              {at >= 0 && <span className={styles.order} aria-hidden="true">{at + 1}</span>}
            </button>
          );
        })}
      </span>
      {ready && <span className={styles.sub}>{holds()}</span>}
      <span className={styles.actions}>
        <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={!ready} onClick={save}>
          {t(editing ? "projectDraft.setupApply" : "projects.add")}
        </button>
        <button type="button" className={styles.quiet} onClick={() => setNaming(null)}>{t("common.cancel")}</button>
      </span>
    </div>
  );
}

export function SetupPagesSection({ s }: { s: SetupState }) {
  const t = useT();
  const { there, ready, pages, setPages, naming, setNaming, change } = s;
  const free = ready.filter((x) => !pages.some((y) => y.key === x.key));
  const roomForMore = there.length + pages.length < LIMITS.pages;

  return (
    <section className={styles.section} aria-labelledby="setup-pages">
      <h3 id="setup-pages" className={styles.h3}>{t("projectDraft.setupPages")}</h3>
      <ul className={styles.chips} aria-label={t("projectDraft.setupThere")}>
        {there.map((x) => <li key={x.id} className={styles.chip}><Glyph icon={x.icon} />{titleOf(t, x)}</li>)}
      </ul>
      {pages.length > 0 && <ul className={styles.rows}>{pages.map((x, i) => <PageRow key={x.key} s={s} page={x} index={i} />)}</ul>}
      {naming && <PageForm s={s} naming={naming} />}
      {!naming && roomForMore && (
        <span className={styles.chips}>
          {free.map((x) => (
            <button key={x.key} type="button" className={styles.pick} onClick={() => change(() => setPages([...pages, x]))}>+ {nameOf(t, x)}</button>
          ))}
          <button type="button" className={styles.pick} onClick={() => setNaming({ title: "", kinds: [] })}>+ {t("projectDraft.setupAddPage")}</button>
        </span>
      )}
    </section>
  );
}
