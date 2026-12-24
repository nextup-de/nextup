// The raise page's conversation (RaiseChat.tsx) as the page shows it: the messages, the short read under the
// latest reply, the advice, and the rail with the point being asked. Pure.
import { stripTags } from "@/features/assist/check";
import { benchmark } from "@/features/ideas/benchmarks";
import { ideaFromTurns } from "@/features/ideas/coach";
import { SCRIPT_MOVES, scriptDials, scriptOverall } from "@/features/ideas/demo-script";
import { DEFAULT_LOCALE } from "@/i18n";
import { adviceFromReading, dialsFromReading } from "@/features/ideas/reading";
import { adviceOf, dialsMoved, dialsOf, splitIdea, splitUpdate, topicLabel, type Topic } from "@/features/ideas/raise";
import { readableLines } from "@/features/ideas/prompts";
import { ideaPath } from "@/features/ideas/page-path";
import type { ChatMsg, PastTopic, Read } from "./RaiseChat";
import { isExtraLine, repeatsAsk } from "./raisePage";
import type { RaiseCtx } from "./useRaisePage";

/** What stands under the latest reply: the one point still unclear - the one being asked, else the next still open. */
const unclearOf = (gaps: RaiseCtx["gaps"]) =>
  [...gaps.filter((g) => g.status === "active"), ...gaps.filter((g) => g.status === "open" || g.status === "unknown")].slice(0, 1);

/**
 * What the latest answer moved: the conversation read up to it, against the one up to the answer before. With the AI's readings, the last two
 * of them, also when the rules answered in between: dials on the two scales do not compare.
 */
function movedBy({ locale, turns, reading, scriptAt, firstIdx, affected, myFiles, benchCtx }: RaiseCtx): Read["moved"] {
  const lastSaid = turns.map((turn) => turn.role).lastIndexOf("user");
  if (lastSaid <= firstIdx) return {};
  if (reading) {
    const [before, now] = turns.flatMap((x) => (x.role === "assistant" && x.reading ? [x.reading] : [])).slice(-2);
    return before && now ? dialsMoved(dialsFromReading(before, locale), dialsFromReading(now, locale)) : {};
  }
  // In the demo script each answer moves a prepared one to three dials (SCRIPT_MOVES), so the card never says nothing changed.
  const prepared = scriptAt >= 2 ? SCRIPT_MOVES[scriptAt - 1] : undefined;
  if (prepared) return prepared;
  const readAt = (n: number) => {
    const { text } = ideaFromTurns(turns.slice(0, n));
    return dialsOf(benchmark({ text, affected, attachments: myFiles.length }, benchCtx, locale).parts, locale);
  };
  return dialsMoved(readAt(lastSaid), readAt(lastSaid + 1));
}

/** The dials as they stand; the demo script reads the five checks its own way. */
function dialsNow({ locale, story, reading, parts, scriptAt }: RaiseCtx) {
  if (reading) return dialsFromReading(reading, locale);
  const dials = dialsOf(parts, locale);
  return story && scriptAt >= 1 ? scriptDials(scriptAt - 1, dials) : dials;
}

const adviceNow = ({ t, locale, story, reading, overall, threshold, scriptAt }: RaiseCtx, team: string) => reading
  ? adviceFromReading(reading, locale)
  : adviceOf(story && scriptAt >= 1 ? scriptOverall(scriptAt - 1) : overall, threshold, team || t("ideas.pageYourTeam"), locale);

function saidMsg({ t }: RaiseCtx, id: string, raw: string): ChatMsg {
  const { said, updated } = splitUpdate(raw);
  return { id, role: "user", text: said, note: updated ? t("ideas.pageIdeaChanged") : null };
}

/**
 * What an earlier reply asked, ticked once that is clear. The reading words its questions anew each turn, and the rules ask their own: a point
 * no longer on the list may be answered or only worded differently, so it stays as it was asked, without a tick.
 */
const askedThen = ({ asked, gaps, script, locale }: RaiseCtx, turnId: string): PastTopic[] => (asked[turnId] ?? []).flatMap((id): PastTopic[] => {
  const known = gaps.filter((x) => x.id === id);
  return known.length || script ? known : [{ id, label: topicLabel(id, locale), ask: id, status: "open", settled: true }];
});

/** The conversation without the first message - that is the idea (ideaMsg) - and what is on its way. */
function conversation(r: RaiseCtx, lastAi: string | null, read: Read): ChatMsg[] {
  const { turns, firstIdx, sending } = r;
  const msgs = turns.flatMap((turn, i): ChatMsg[] => {
    if (i === firstIdx) return [];
    if (turn.role === "user") return [saidMsg(r, turn.id, turn.text)];
    const latest = turn.id === lastAi; // its read stays while the next reply is on its way, so the page does not jump
    return [{
      id: turn.id, role: "ai", text: stripTags(turn.text), read: latest ? read : undefined, asked: latest ? undefined : askedThen(r, turn.id),
    }];
  });
  if (sending && turns.length) msgs.push(saidMsg(r, "sending", sending.text));
  if (sending?.reply) msgs.push({ id: "reply", role: "ai", text: stripTags(sending.reply) });
  return msgs;
}

/**
 * On top: the idea as it was asked - its title, what was written under it, and its details (the start page's receiver, colleague and meeting
 * lines, who it affects, the files).
 */
export function ideaMsg({ t, affected, myFiles }: Pick<RaiseCtx, "t" | "affected" | "myFiles">, firstText: string): ChatMsg {
  const { description, context } = splitIdea(stripTags(firstText));
  const body = readableLines(context.split("\n").filter((line) => !isExtraLine(line)).join("\n")).trim();
  const details = [
    ...(affected.length ? [{ key: t("ideas.pageDetailAffected"), value: affected.join(", ") }] : []),
    ...myFiles.map((f) => ({ key: t("ideas.pageDetailFile"), value: f.name })),
  ];
  return { id: "idea", role: "user", text: description, idea: { body, details } };
}

const publishedMsg = ({ t, href, draft }: RaiseCtx, lead: string): ChatMsg => ({
  id: "published", role: "ai", text: t("ideas.pagePublishedMsg", { lead }),
  link: draft?.caseId ? { label: t("ideas.pageOpenCase"), href: href(ideaPath(draft.caseId)) } : undefined,
});

/** "Ask this now" on the rail: the coach asks that step straight away. */
function askMsg({ t, locale }: RaiseCtx, gap: RaiseCtx["gaps"][number]): ChatMsg {
  const topic = locale === DEFAULT_LOCALE ? gap.label.toLowerCase() : gap.label;
  const text = repeatsAsk(gap) ? gap.ask : t(gap.status === "unknown" ? "ideas.pageBackTo" : "ideas.pageJumpTo", { topic, ask: gap.ask });
  return { id: "ask:" + gap.id, role: "ai", text };
}

/** The rail while one step is asked out of turn: that one shows as the one being asked, until the answer is sent. */
const railWith = (gaps: RaiseCtx["gaps"], asking: Topic): Topic[] =>
  gaps.map((g) => ({ ...g, status: g.id === asking.id ? "active" : g.status === "active" ? "open" : g.status }));

/** The rail beside the chat. Published, the idea is on a desk and no question waits for the author any more, answered or not: there is none. */
export const railShown = (gaps: Topic[], asking: Topic | null, published: boolean): Topic[] =>
  published ? [] : asking ? railWith(gaps, asking) : gaps;

export function chatView(r: RaiseCtx, lead: string, team: string) {
  const { script, sending, published, turns, gaps, reading, firstIdx, ask } = r;
  const lastAi = turns.findLast((turn) => turn.role === "assistant")?.id ?? null;
  const unclear = unclearOf(gaps);
  const byAi = !!reading || !!script; // the demo script reads as the AI does; a live page without a model says it does not
  // The dials themselves stand once, on top of the chat; under the latest reply only what moved and the point still unclear.
  const liveDials = dialsNow(r);
  const msgs = conversation(r, lastAi, { dials: liveDials, moved: movedBy(r), open: published ? [] : unclear, byAi });

  const firstText = firstIdx >= 0 ? turns[firstIdx].text : sending && !turns.length ? sending.text : null;
  if (firstText) msgs.unshift(ideaMsg(r, firstText));
  if (published) msgs.push(publishedMsg(r, lead));
  const asking = !sending && !published && ask ? gaps.find((g) => g.ask === ask) ?? null : null;
  if (asking) msgs.push(askMsg(r, asking));

  return { lastAi, unclear, advice: adviceNow(r, team), byAi, liveDials, msgs, firstText, asking, railGaps: railShown(gaps, asking, published) };
}
