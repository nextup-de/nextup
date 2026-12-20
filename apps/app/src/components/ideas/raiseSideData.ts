"use client";
// What the raise page's side panel (RaiseSidebar.tsx) and composers show: the chips of the open idea's choices,
// the open draft's card with its actions, and the ideas list. Made each render from that render's state.
import type { ReactNode } from "react";
import { mineOf } from "@/features/cases/selectors";
import { isSampleId } from "@/features/demo/sample-data";
import { stripTags } from "@/features/assist/check";
import { clockLabel, dayGroup, whenGroup, whenLabel } from "@/features/ideas/raise";
import type { Chip } from "./RaiseComposer";
import type { MenuView } from "./RaiseMenu";
import type { DraftCard, IdeaRow } from "./RaiseSidebar";
import type { Menu, View } from "./raisePage";
import type { RaiseCtx } from "./useRaisePage";

type ChipActs = { openMenu: (at: NonNullable<Menu>["at"], v?: MenuView) => void; setAffected: (next: string[]) => void; removeFile: (id: string) => void };

export function chipsOf(r: RaiseCtx, { openMenu, setAffected, removeFile }: ChipActs) {
  const { t, stage, affected, extras, preview, key, myFiles } = r;
  const chips: Chip[] = (() => {
    const at = stage === "start" ? "start" : "card";
    const out: Chip[] = [];
    if (affected.length) out.push({ key: "a", title: affected.length === 1 ? affected[0] : affected[0] + " +" + (affected.length - 1), sub: t("ideas.pageChipAffected"), kind: "affected", lead: "", icon: "affected", open: () => openMenu(at, "affected"), remove: () => setAffected([]) });
    if (extras.vis !== "public") out.push(extras.vis === "private"
      ? { key: "v", title: t("ideas.pageChipPrivate"), sub: t("ideas.pageChipPrivateSub"), kind: "private", lead: "", icon: "lock", open: () => openMenu(at, "vis"), remove: () => preview.setExtras(key, { vis: "public", visTo: [] }) }
      : { key: "v", title: t("ideas.pageChipCustom"), sub: extras.visTo.length ? t("ideas.pageChipSelected", { n: extras.visTo.length }) : t("ideas.pageChipPickWho"), kind: "custom", lead: "", icon: "affected", open: () => openMenu(at, "visPick"), remove: () => preview.setExtras(key, { vis: "public", visTo: [] }) });
    return out;
  })();
  const fileChips: Chip[] = myFiles.map((f) => ({ key: f.id, title: f.name, sub: t("ideas.pageChipAttached"), kind: "file", lead: (f.name.split(".").pop() || "file").slice(0, 4).toUpperCase(), img: f.img ? f.url : undefined, open: () => openMenu(stage === "start" ? "start" : "card", "file"), remove: () => removeFile(f.id) }));
  return { chips, fileChips };
}

type CardIn = { shownView: View; go: (v: View) => void; chips: Chip[]; fileChips: Chip[]; menu: ReactNode };

export function cardOf(r: RaiseCtx, { shownView, go, chips, fileChips, menu }: CardIn): DraftCard | null {
  const { t, stage, draft, idea, published, studio, firstIdx, edit, setMenu, turns, showToast, toStart, nav } = r;
  return stage === "chat" && draft ? {
    title: draft.title || idea.title, published, onRename: (title) => void studio.save({ title }),
    hasIdea: firstIdx >= 0, ideaOn: shownView === "idea", ideaEdited: !!edit, onIdea: () => { setMenu(null); go(shownView === "idea" ? "chat" : "idea"); },
    aiOn: shownView === "analysis", analysed: turns.length > 0, onAI: () => go(shownView === "analysis" ? "chat" : "analysis"),
    acts: chips, files: fileChips,
    saveLabel: published ? t("ideas.pageSavedPublished", { time: clockLabel(draft.updatedAt) }) : draft.updatedAt ? t("ideas.pageSavedAt", { time: clockLabel(draft.updatedAt) }) : t("ideas.pageSaveAsDraft"), saved: !!draft.updatedAt,
    onSave: () => { void studio.save({}).then((ok) => showToast(t(ok ? "ideas.pageToastDraftSaved" : "ideas.pageToastSaveFailed"))); },
    discardLabel: published ? t("ideas.pageRemoveFromList") : t("ideas.pageDiscardDraft"),
    onDiscard: () => { void studio.discard().then(() => { toStart(); nav({ idea: null }, "replace"); }); showToast(t(published ? "ideas.pageToastRemoved" : "ideas.pageToastDiscarded")); },
    menu,
  } : null;
}

export function rowsOf(r: RaiseCtx): IdeaRow[] {
  const { t, locale, query, studio, stage, draft, turns, now, preview, sampleData, S, me, f } = r;
  const needle = query.trim().toLowerCase();
  return studio.drafts
    .filter((d) => !needle || (d.title || t("ideas.pageUntitled")).toLowerCase().includes(needle))
    .map((d) => {
      const current = stage === "chat" && d.id === draft?.id;
      const last = current ? turns[turns.length - 1] : undefined;
      return {
        id: d.id, title: d.title, when: whenLabel(d.updatedAt, now, locale), group: whenGroup(d.updatedAt, now), current, pinned: preview.pinned.includes(d.id), published: d.status === "published",
        preview: last ? stripTags(last.text) : d.status === "published" ? t("ideas.pageRowPublished") : t("ideas.pageRowContinue"),
      };
    })
    // The Demo data switch: the sample cases this person raised. They have no draft behind them, so a click opens the case.
    .concat(!sampleData ? [] : mineOf(S, me).filter((c) => isSampleId(c.id) && (!needle || c.title.toLowerCase().includes(needle))).map((c) => ({
      id: c.id, title: c.title, when: f(c.raisedDay), group: dayGroup(S.day - c.raisedDay), current: false, pinned: false, published: true, preview: t("ideas.pageRowPublished"),
    })));
}
