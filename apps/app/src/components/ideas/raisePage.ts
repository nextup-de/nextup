// What the raise page (Raise.tsx), its hooks (useRaise*.ts) and its view builders share: the screens of an open idea,
// the open menu, the desks to choose from, and the old start-page lines an older draft still carries. Pure.
import { LOCALES, translate, type MessageKey } from "@/i18n";
import { FILLED_ANSWERS } from "@/features/ideas/demo-script";
import type { Desk } from "@/features/ideas/desks";
import type { Topic } from "@/features/ideas/raise";
import type { MenuView } from "./RaiseMenu";

// Older drafts carry the start page's former receiver, colleague and meeting lines in the first message; these
// still recognise them (in any language the catalog has) so they stay hidden. Built on first use: in the browser the
// catalogs arrive after this module loads, and Raise waits for every language (useCatalogs in useRaiseState.ts).
const escapeRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const lineRes = (key: MessageKey) => LOCALES.map((l) => new RegExp("^" + translate(l, key).split(/\{\w+\}/).map(escapeRe).join("(.+)") + "$"));
let extraLineRes: RegExp[][] | null = null;
const extraLines = () => (extraLineRes ??= [lineRes("ideas.pageExtraReceiver"), lineRes("ideas.pageExtraColleagues"), lineRes("ideas.pageExtraMeeting")]);
const lineMatch = (res: RegExp[], line: string) => { for (const re of res) { const m = line.match(re); if (m) return m; } return null; };
export const isExtraLine = (line: string) => extraLines().some((res) => lineMatch(res, line.trim()));

// A reading's point is one question, so its short name is the same words: said once.
export const repeatsAsk = (g: Topic) => g.label === g.ask.replace(/[.?]$/, "");

// The author's messages (the idea, then answers) before it can be published: the demo script's pace, and the most a
// rail from the AI reading can hold it back (its questions are asked afresh each turn, so they cannot be checked off).
export const MIN_EXCHANGES = FILLED_ANSWERS + 1;
export type DeskPlan = { desks: Desk[]; aiOff: boolean }; // the desks to choose from, and whether the keywords made the proposal
export type Menu = { at: "start" | "chat" | "card" | "add"; view: MenuView } | null; // "start": under a start-page toolbar button; "add": over a chat one

// The screens of an open idea, as the URL names them (`?idea=<draft id>&view=…`, no view = the chat). The URL
// is the source of truth for which idea and which screen are open, so the browser's back and forward walk
// the screens and a reload or a shared link opens the same place. Which screens an idea may show comes from
// its own state (messages, finalized, published), never from the URL: a screen it is past or not yet at
// falls back to the chat, and a published idea stays read-only - going back never undoes anything.
export type View = "chat" | "idea" | "analysis" | "preview" | "export";
export const VIEWS: readonly string[] = ["idea", "analysis", "preview", "export"];
