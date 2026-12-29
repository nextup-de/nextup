"use client";
// What the raise page (Raise.tsx) reads off its state: the open idea, the reading, the rail and whether the idea
// may be published, and what the routing says about who receives it.
import { useMemo } from "react";
import { closest, evaluate } from "@/features/evaluate";
import { benchmark } from "@/features/ideas/benchmarks";
import { ideaFromTurns } from "@/features/ideas/coach";
import { ideaContext, turnLimitReached } from "@/features/ideas/drafts";
import { DEFAULT_LOCALE } from "@/i18n";
import { gapsFromReading, latestReading, proposalOf } from "@/features/ideas/reading";
import { answeredOf, gapsOf, ideaNow, openCount, splitIdea, topicsOf, type Topic } from "@/features/ideas/raise";
import { MIN_EXCHANGES } from "./raisePage";
import type { RaiseState } from "./useRaiseState";

/** The open idea: its conversation, what it says now and what NextUp reads in it. */
function useOpenIdea(st: RaiseState) {
  const { script, locale, seed, S, story, studio, preview, draft, live, sending, slot: key, files, startAff } = st;
  const extras = preview.extras(key);
  const myFiles = useMemo(() => files[key] ?? [], [files, key]);
  const turns = useMemo(() => draft?.turns ?? [], [draft]);
  const idea = useMemo(() => ideaFromTurns(turns), [turns]);
  const affected = draft?.affected ?? startAff;
  const storedParts = live?.parts ?? draft?.scores ?? [];
  // The model's reading of the idea: what the page shows. Null: no model, or it failed - the keyword benchmark answers.
  // While a message is on its way the page stays with the reply it answers: the new reading lands with its own
  // reply, so the dials under the old one do not jump and jump back.
  const reading = script ? null : live && !sending ? live.reading : latestReading(turns);
  const overall = studio.overall;
  const published = draft?.status === "published";
  const firstIdx = turns.findIndex((t) => t.role === "user");
  const current = useMemo(() => ideaNow(turns), [turns]); // the first message with every answer since in its context
  const edit = draft ? preview.edits[draft.id] ?? null : null;
  const shown = splitIdea(edit ? edit.text : current);
  // The demo script: where this conversation stands in it (-1 once the author wrote their own words).
  const scriptAt = story ? story.step(turns) : -1;
  // The rail: the topics prepared when the idea was raised - for a draft from an earlier visit, worked out
  // again from its first message. As many as the idea needs: one or two for a precise one, many for a vague one.
  const benchCtx = useMemo(() => ideaContext(seed.routes, seed.goals, S.cases, seed.spend), [seed.routes, seed.goals, seed.spend, S.cases]);
  // The scores come from the studio in the default language; in another one they are read again from the conversation.
  const parts = locale === DEFAULT_LOCALE || !turns.length ? storedParts : benchmark({ text: idea.text, affected, attachments: myFiles.length }, benchCtx, locale).parts;
  return { key, extras, myFiles, turns, idea, affected, reading, overall, published, firstIdx, current, edit, shown, scriptAt, benchCtx, parts };
}
type OpenIdea = ReturnType<typeof useOpenIdea>;

/** What is still open on the idea, and whether it may be published. */
function useRail(st: RaiseState, o: OpenIdea) {
  const { locale, story, preview, draft, sending, slot, topics, busy } = st;
  const { myFiles, turns, affected, reading, published, firstIdx, scriptAt, benchCtx, parts } = o;
  const myTopics = topics[slot] ?? (firstIdx >= 0 ? topicsOf(benchmark({ text: turns[firstIdx].text, affected: [], attachments: 0 }, benchCtx, locale).parts, locale) : []);
  // Each answer since the idea, with the benchmark as it stood just before it: answeredOf replays them, so a
  // topic is checked off once the author has answered it, in their own words, even where the benchmark cannot tell.
  const rounds = useMemo(() => turns.flatMap((tn, i) => (i <= firstIdx || tn.role !== "user" ? []
    : [{ said: tn.text, parts: benchmark({ text: ideaFromTurns(turns.slice(0, i)).text, affected, attachments: myFiles.length }, benchCtx, locale).parts }])),
  [turns, firstIdx, affected, myFiles.length, benchCtx, locale]);
  const unknownHere = draft ? preview.unknown[draft.id] ?? [] : [];
  // The demo script has its own eight topics, cleared one per answer, as long as the conversation follows it.
  // With the AI reading on, the rail is the reading's open questions instead.
  const gaps: Topic[] = !draft || !turns.length ? [] : reading ? gapsFromReading(reading, unknownHere) : story && scriptAt >= 1 ? story.rail(scriptAt)
    : gapsOf(myTopics, parts, unknownHere, locale, answeredOf(myTopics, rounds, unknownHere, locale));
  // Publishing waits until the rail is done: every topic answered, checked off or "not sure", and NextUp has
  // replied - after one answer for a precise idea, after many for a vague one. The demo script keeps its
  // own pace: the idea and the two answers the controls fill.
  const said = turns.filter((t) => t.role === "user").length;
  const scripted = story && scriptAt >= MIN_EXCHANGES ? story.outgoing : null; // the case the script publishes
  // At the turn limit no further question can be asked: the rail counts as done, and the last look lists what is still open.
  const atLimit = turnLimitReached(turns.length);
  const railDone = scriptAt >= 1 ? said >= MIN_EXCHANGES
    : turns.some((t) => t.role === "assistant") && (openCount(gaps) === 0 || (reading !== null && said >= MIN_EXCHANGES) || atLimit);
  const stillOpen = atLimit && !published ? gaps.filter((g) => g.status === "open" || g.status === "active").map((g) => g.label) : [];
  const canFinalize = turns.length > 0 && !busy && !sending && (railDone || published);
  return { myTopics, rounds, gaps, said, scripted, railDone, stillOpen, canFinalize };
}

export function useRaiseDerived(st: RaiseState) {
  const { seed, S, studio, draft, sending, who, startText, evalOn } = st;
  const open = useOpenIdea(st);
  const rail = useRail(st, open);
  const { idea, affected, myFiles, reading } = open;

  // The first reply is ready, or failed: the orb under the first message goes.
  const replied = !!draft?.turns.some((t) => t.role === "assistant") || !!sending?.reply || !!studio.error;
  const evaluating = evalOn && !replied;

  // What the evaluation and the analysis say about who receives it: the routing, run here on the open idea.
  const ev = useMemo(() => {
    if (!idea.text && !startText.trim()) return null;
    return evaluate({ kind: "idea", text: idea.text || startText, affected, attachments: myFiles.length, who }, { ...seed, cases: S.cases }, reading ? proposalOf(reading) : null);
  }, [idea.text, startText, affected, myFiles.length, who, seed, S.cases, reading]);

  const similar = useMemo(() => {
    if (!idea.text) return null;
    return closest(idea.text, S.cases.filter((c) => c.open && c.id !== draft?.caseId), (c) => c.title);
  }, [idea.text, S.cases, draft?.caseId]);

  return { ...open, ...rail, evaluating, ev, similar };
}
