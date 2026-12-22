"use client";
// The raise page's handlers (Raise.tsx): who it affects and its files, the menus, a new or another idea, sending
// from the start page and in the chat, and edits from the Idea view. Made each render from that render's state.
import type React from "react";
import { newId } from "@/features/cases/events";
import { benchmark } from "@/features/ideas/benchmarks";
import { promptContext, segsContext, EMPTY_BODY } from "@/features/ideas/prompts";
import { answeredOf, ideaUpdateMarker, isUnsure, MAX_TOPICS, topicIn, topicsOf, type Topic } from "@/features/ideas/raise";
import { track } from "@/components/testing/track";
import type { MenuView } from "./RaiseMenu";
import type { Look } from "./PublishPreview";
import type { FileItem } from "./raisePreview";
import type { Menu, View } from "./raisePage";
import type { RaiseCtx } from "./useRaisePage";

type Inputs = { go: (v: View) => void; openLook: () => void; lastAi: string | null; unclear: Topic[]; extraLines: string[] };

export function raiseHandlers(r: RaiseCtx, { go, openLook, lastAi, unclear, extraLines }: Inputs) {
  const { t, locale, showToast, studio, preview, draft, sending, urlIdea, nav, toStart, startField, chatField, caretRef, slot, setAliases, setSb,
    setFiles, startAff, setStartAff, setMenu, setTopics, setStage, startText, setStartText, segs, setSegs, setEvalOn, text, setText, ask, setAsk, setAsked,
    keepEdit, setKeepEdit, menu, key, myFiles, affected, evaluating, benchCtx, published, gaps, scriptAt, reading, myTopics, rounds, parts, edit, said, current } = r;
  const setAffected = (next: string[]) => { if (draft) void studio.save({ affected: next }); else setStartAff(next); };
  const setMyFiles = (next: FileItem[]) => {
    setFiles((f) => ({ ...f, [key]: next }));
    if (draft) void studio.save({ attachments: next.length });
  };
  const addFiles = (list: FileList | null) => {
    const picked = Array.from(list ?? []).filter((f) => f.type.startsWith("image/") || f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    if (!picked.length) return;
    setMyFiles([...myFiles, ...picked.map((f) => ({ id: newId("f"), name: f.name, url: URL.createObjectURL(f), img: f.type.startsWith("image/"), file: f }))]);
    setMenu(null);
  };
  const removeFile = (id: string) => {
    const f = myFiles.find((x) => x.id === id);
    if (f) URL.revokeObjectURL(f.url);
    setMyFiles(myFiles.filter((x) => x.id !== id));
  };
  const openMenu = (at: NonNullable<Menu>["at"], v: MenuView = "main") => setMenu({ at, view: v });

  // Leaving a draft the start form made: remember which slot holds its choices, for when it is reopened.
  const leave = () => { if (draft && slot !== draft.id) setAliases((a) => ({ ...a, [draft.id]: slot })); setSb((x) => (x === "open" ? "auto" : x)); };
  const newIdea = () => {
    leave(); toStart();
    if (urlIdea) nav({ idea: null });
    setTimeout(() => startField.current?.focus(), 60);
  };
  // Another idea: the URL names it, and the URL's effect (useRaiseSync.ts) opens it.
  const openDraft = (id: string) => { leave(); nav({ idea: id, view: "chat" }); };

  // Send from the start page: the line, the context and the chosen extras go as the first message. The chat
  // opens at once with it on top; the evaluation plays under it, with the orb, until the coach has answered.
  const startRaise = () => {
    const main = startText.trim(), ctx = segsContext(segs);
    if (main.length < 3 || evaluating) return;
    const message = main + (ctx ? "\n\n" + ctx : "");
    // Every idea, the demo script's too, lands in the chat: NextUp's reply, its short read and what is still unclear.
    setMenu(null); setEvalOn(true);
    setTopics((x) => ({ ...x, [slot]: topicsOf(benchmark({ text: message, affected: startAff, attachments: myFiles.length }, benchCtx, locale).parts, locale) }));
    void studio.send(message, { affected: startAff, attachments: myFiles.length });
    track("coach_message_sent", { n: 1 });
    setStage("chat"); setStartText(""); setSegs(EMPTY_BODY); caretRef.current = null;
  };

  const send = () => {
    const typed = text.trim();
    if (!typed || sending) return;
    if (/^(publish( now)?|veröffentlichen)$/i.test(typed)) { setText(""); openLook(); return; }
    if (/^(review analysis|analyse prüfen)$/i.test(typed)) { setText(""); go("analysis"); return; }
    if (published) { showToast(t("ideas.pageToastPublished")); return; }
    if (typed.length < 3) return;
    // "Not sure": the active topic becomes unknown, and the coach is told not to ask it again - nor the ones
    // the author has answered, this message included, so the coach and the rail agree on what is still open.
    const skip = draft ? [...(preview.unknown[draft.id] ?? [])] : [];
    const unsure = draft && isUnsure(typed) ? (gaps.find((g) => g.ask === ask) ?? gaps.find((g) => g.status === "active")) : undefined;
    if (draft && unsure) { preview.markUnknown(draft.id, unsure.id); skip.push(unsure.id); }
    // This answer counts as the replay will count it (answeredOf), so the coach does not ask the same point straight back.
    if (draft && scriptAt < 1 && !reading) skip.push(...answeredOf(myTopics, [...rounds, { said: typed, parts }], skip, locale));
    // Edits made in the Idea view travel with this message, so the coach and the score see them.
    const message = edit ? typed + ideaUpdateMarker() + edit.text : typed;
    if (draft && edit) preview.edit(draft.id, null);
    if (lastAi && unclear.length) setAsked((a) => (a[lastAi] ? a : { ...a, [lastAi]: unclear.map((g) => g.id) }));
    // In the route's language, at most 20; a reading's question is cut to the 300 characters the route takes (they say which).
    void studio.send(message, { affected, attachments: myFiles.length, skip: [...new Set(skip.map((k) => topicIn(k, locale).slice(0, 300)))].slice(0, MAX_TOPICS) })
      .then((r) => { if (r === "failed") setText((x) => x || typed); });
    track("coach_message_sent", { n: said + 1, unsure: Boolean(unsure) });
    setText(""); setAsk(null);
  };

  const editIdea = (description: string, context: string) => {
    if (!draft) return;
    preview.edit(draft.id, { orig: current, text: description + (context.trim() ? "\n\n" + context : "") });
  };
  const editLook = (l: Look) => editIdea(l.description, [promptContext(l.context, l.prompts), extraLines.join("\n")].filter(Boolean).join("\n"));

  const keepEditing = () => { setKeepEdit(lastAi); setTimeout(() => chatField.current?.focus(), 0); };
  // Keep editing, then nothing written and the focus gone elsewhere (not into the dock's own buttons or menus): Publish is back.
  const leftEmpty = (e: React.FocusEvent<HTMLDivElement>) => {
    if (keepEdit !== null && keepEdit === lastAi && !text.trim() && !menu && !e.currentTarget.contains(e.relatedTarget as Node | null)) setKeepEdit(null);
  };

  return { setAffected, addFiles, removeFile, openMenu, newIdea, openDraft, startRaise, send, editLook, keepEditing, leftEmpty };
}
