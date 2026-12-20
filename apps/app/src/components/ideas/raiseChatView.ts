// The raise page's conversation (RaiseChat.tsx) as the page shows it: the messages, the short read under the
// latest reply, the advice, and the rail with the point being asked. Pure.
import { stripTags } from "@/features/assist/check";
import { benchmark } from "@/features/ideas/benchmarks";
import { ideaFromTurns } from "@/features/ideas/coach";
import { SCRIPT_MOVES, scriptDials, scriptOverall } from "@/features/ideas/demo-script";
import { DEFAULT_LOCALE } from "@/i18n";
import { adviceFromReading, dialsFromReading } from "@/features/ideas/reading";
import { adviceOf, dialsMoved, dialsOf, splitIdea, splitUpdate, topicLabel, type Dial, type Topic } from "@/features/ideas/raise";
import { ideaPath } from "@/features/ideas/page-path";
import { repeatsAsk, type ChatMsg, type PastTopic, type Read } from "./RaiseChat";
import { isExtraLine } from "./raisePage";
import type { RaiseCtx } from "./useRaisePage";

export function chatView(r: RaiseCtx, lead: string, team: string) {
  const { t, locale, script, story, href, sending, published, turns, gaps, reading, overall, threshold, scriptAt, firstIdx, affected, myFiles,
    benchCtx, parts, asked, ask, draft } = r;
  // Under the latest reply: the one point still unclear - the one being asked, else the next still open.
  const lastAi = [...turns].reverse().find((t) => t.role === "assistant")?.id ?? null;
  const unclear = [...gaps.filter((g) => g.status === "active"), ...gaps.filter((g) => g.status === "open" || g.status === "unknown")].slice(0, 1);

  // The conversation without the first message - that is the idea, shown in the Idea view.
  const advice = reading ? adviceFromReading(reading, locale) : adviceOf(story && scriptAt >= 1 ? scriptOverall(scriptAt - 1) : overall, threshold, team || t("ideas.pageYourTeam"), locale);
  // Under the latest reply: what the answer before it moved, and the point still unclear. Under an earlier one:
  // what it asked, ticked once that is clear. The dials themselves stand once, on top of the chat.
  // What the latest answer moved: the conversation read up to it, against the one up to the answer before.
  const lastSaid = turns.map((t) => t.role).lastIndexOf("user");
  const scoreAt = (ts: typeof turns, aff: readonly string[], att: number) => benchmark({ text: ideaFromTurns(ts).text, affected: aff, attachments: att }, benchCtx, locale);
  const readAt = (n: number) => dialsOf(scoreAt(turns.slice(0, n), affected, myFiles.length).parts, locale);
  // In the demo script each answer moves a prepared one to three dials (SCRIPT_MOVES), so the card never says nothing changed.
  // Against the reading before it, also when the rules answered in between: dials on the two scales do not compare.
  const aiReads = turns.flatMap((x) => (x.role === "assistant" && x.reading ? [x.reading] : []));
  const readBefore = aiReads.length >= 2 ? aiReads[aiReads.length - 2] : null, readNow = aiReads[aiReads.length - 1] ?? null;
  const moved = lastSaid <= firstIdx ? {} : reading ? (readBefore && readNow ? dialsMoved(dialsFromReading(readBefore, locale), dialsFromReading(readNow, locale)) : {})
    : scriptAt >= 2 && SCRIPT_MOVES[scriptAt - 1] ? SCRIPT_MOVES[scriptAt - 1] : dialsMoved(readAt(lastSaid), readAt(lastSaid + 1));
  const scripted0 = (d: Dial[], answers: number) => (story && scriptAt >= 1 ? scriptDials(answers, d) : d); // the demo script reads the five checks its own way
  const byAi = !!reading || !!script; // the demo script reads as the AI does; a live page without a model says it does not
  const liveDials = reading ? dialsFromReading(reading, locale) : scripted0(dialsOf(parts, locale), scriptAt - 1);
  const read: Read = { dials: liveDials, moved, open: published ? [] : unclear, byAi };
  const ideaChanged = t("ideas.pageIdeaChanged");
  const msgs: ChatMsg[] = turns.flatMap((turn, i): ChatMsg[] => {
    if (i === firstIdx) return [];
    if (turn.role === "user") { const u = splitUpdate(turn.text); return [{ id: turn.id, role: "user", text: u.said, note: u.updated ? ideaChanged : null }]; }
    return [{
      id: turn.id, role: "ai", text: stripTags(turn.text),
      read: turn.id === lastAi ? read : undefined, // stays while the next reply is on its way, so the page does not jump
      // The reading words its questions anew each turn, and the rules ask their own: a point no longer on the list
      // may be answered or only worded differently, so it stays as it was asked, without a tick.
      asked: turn.id === lastAi ? undefined : (asked[turn.id] ?? []).flatMap((id): PastTopic[] => {
        const g = gaps.filter((x) => x.id === id);
        return g.length || script ? g : [{ id, label: topicLabel(id, locale), ask: id, status: "open", settled: true }];
      }),
    }];
  });
  if (sending) {
    if (turns.length) { const u = splitUpdate(sending.text); msgs.push({ id: "sending", role: "user", text: u.said, note: u.updated ? ideaChanged : null }); }
    if (sending.reply) msgs.push({ id: "reply", role: "ai", text: stripTags(sending.reply) });
  }
  // On top: the idea as it was asked - its title, what was written under it, and its details (the start
  // page's receiver, colleague and meeting lines, who it affects, the files).
  const firstText = firstIdx >= 0 ? turns[firstIdx].text : sending && !turns.length ? sending.text : null;
  if (firstText) {
    const { description, context } = splitIdea(stripTags(firstText));
    const details: { key: string; value: string }[] = affected.length ? [{ key: t("ideas.pageDetailAffected"), value: affected.join(", ") }] : [];
    const body = context.split("\n").filter((line) => !isExtraLine(line)).join("\n").trim();
    myFiles.forEach((f) => details.push({ key: t("ideas.pageDetailFile"), value: f.name }));
    msgs.unshift({ id: "idea", role: "user", text: description, idea: { body, details } });
  }
  if (published) msgs.push({ id: "published", role: "ai", text: t("ideas.pagePublishedMsg", { lead }),
    link: draft?.caseId ? { label: t("ideas.pageOpenCase"), href: href(ideaPath(draft.caseId)) } : undefined });
  // "Ask this now" on the rail: the coach asks that step straight away, and the rail shows it as the one
  // being asked, until the answer is sent.
  const asking = !sending && !published && ask ? gaps.find((g) => g.ask === ask) ?? null : null;
  if (asking) msgs.push({ id: "ask:" + asking.id, role: "ai", text: repeatsAsk(asking) ? asking.ask : t(asking.status === "unknown" ? "ideas.pageBackTo" : "ideas.pageJumpTo", { topic: locale === DEFAULT_LOCALE ? asking.label.toLowerCase() : asking.label, ask: asking.ask }) });
  const railGaps: Topic[] = asking ? gaps.map((g) => ({ ...g, status: g.id === asking.id ? "active" : g.status === "active" ? "open" : g.status })) : gaps;

  return { lastAi, unclear, advice, byAi, liveDials, msgs, firstText, asking, railGaps };
}
