"use client";
// The idea studio's side of the conversation (docs/IDEAS.md): the drafts list, the open draft,
// one message at a time streamed from /api/<company>/ideas/turn, and the actions on a draft.
// Server mode keeps drafts in Postgres through server/actions/ideas.ts; the local demo keeps them
// in this browser (localDrafts.ts), per person like the database (`owner`). Either way the
// benchmark comes from the server route -
// except on the static demo (app/demo), which passes `local`: there nothing leaves the browser, the
// benchmark runs here and the coach is the demo script (features/ideas/demo-script) or the offline one.
import { useCallback, useEffect, useRef, useState } from "react";
import type { BenchmarkContext, BenchmarkId, BenchmarkPart } from "@/features/ideas/benchmarks";
import { DEFAULT_PUBLISH_THRESHOLD } from "@/features/ideas/benchmarks";
import type { KnownCase } from "@/features/evaluate";
import type { Reply } from "@/features/ideas/replies";
import type { DraftSummary, DraftView } from "@/features/ideas/drafts";
import { ideaFromTurns } from "@/features/ideas/coach";
import { scoreDraft } from "@/features/ideas/drafts";
import { latestReading, type Reading } from "@/features/ideas/reading";
import type { Progress, Timings } from "@/features/ideas/progress";
import type { BrainProposal } from "@/features/routing/brain";
import { draftScope, localDrafts } from "@/components/ideas/studio/localDrafts";
import { flights, recoverLost, sendTurn, watching, type Flight } from "@/components/ideas/studio/studioTurn";
import { brainProposalAction } from "@/server/actions/brain";
import { dataOrNull } from "@/server/actions/result";
import {
  discardIdeaDraftAction, getIdeaDraftAction, ideaRepliesAction, listIdeaDraftsAction, publishIdeaDraftAction, saveIdeaDraftAction,
} from "@/server/actions/ideas";

type Delta = Record<BenchmarkId, number> & { overall: number };
export type Live = { parts: BenchmarkPart[]; overall: number; delta: Delta | null; sameAs: KnownCase | null; replies: Reply[]; reading: Reading | null };
export type Sending = { text: string; reply: string; step?: "reading" | "coaching" } | null;
export type Meta = { title?: string; affected?: string[]; attachments?: number };
export type Sent = "ok" | "failed" | "dropped"; // what became of a message; failed: it was not stored
export type Recovered = { text: string; first: boolean }; // first: it was the idea itself, so its draft is gone too

// The evaluation while a message is on its way: what has happened so far, and the phase times this browser expects.
export type EvalRun = { progress: Progress; timings: Timings };

export function useIdeaStudio(slug: string, serverMode: boolean, owner: string, local: BenchmarkContext | null = null) {
  const mine = draftScope(slug, owner); // this browser's drafts are their author's alone, as in the database
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [threshold, setThreshold] = useState(DEFAULT_PUBLISH_THRESHOLD);
  const [draft, setDraft] = useState<DraftView | null>(null); // null = a new idea, not stored yet
  const [live, setLive] = useState<Live | null>(null);
  const [sending, setSending] = useState<Sending>(null);
  const [evalRun, setEvalRun] = useState<EvalRun | null>(null);
  const learned = useRef<Timings | null>(null);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [recovered, setRecovered] = useState<Recovered | null>(null);
  const abort = useRef<AbortController | null>(null); // the static demo's pause; a real message is never cut off (see Flight)
  const opened = useRef<string | null>(null); // the draft last opened, so a slow answer for another one is dropped

  // The drafts list, from the server or this browser. Always async, so an effect can call it.
  const fetchList = useCallback(async (): Promise<{ drafts: DraftSummary[]; threshold: number | null } | null> => {
    if (!serverMode) return { drafts: localDrafts.list(mine), threshold: null };
    const r = await listIdeaDraftsAction({ slug });
    return r.ok ? { drafts: r.data.drafts, threshold: r.data.threshold } : null;
  }, [slug, serverMode, mine]);
  const apply = (r: { drafts: DraftSummary[]; threshold: number | null } | null) => {
    if (r) { setDrafts(r.drafts); if (r.threshold !== null) setThreshold(r.threshold); }
    setLoaded(true);
  };
  const refresh = useCallback(async () => apply(await fetchList()), [fetchList]);

  useEffect(() => {
    let on = true;
    void fetchList().then((r) => { if (on) apply(r); });
    return () => { on = false; };
  }, [fetchList]);

  const load = useCallback(async (id: string) => (serverMode ? dataOrNull(await getIdeaDraftAction({ slug, id })) : localDrafts.get(mine, id)), [slug, serverMode, mine]);
  const fromView = (d: DraftView | null): Live | null => (d && d.scores.length ? { parts: d.scores, overall: d.overall, delta: null, sameAs: null, replies: [], reading: latestReading(d.turns) } : null);

  // The page shows a message still on its way, sent before it last left, until that lands.
  const follow = useCallback((f: Flight) => {
    setSending({ text: f.text, reply: "" });
    void f.landed.then(async () => {
      const d = await load(f.id);
      if (opened.current !== f.id) return;
      setDraft(d); setLive(fromView(d)); setSending(null);
      void refresh();
    });
  }, [load, refresh]);

  // Back on the page: the message it had open and still on its way. A reload instead lost its message: put it back.
  useEffect(() => {
    const id = watching.get(mine), f = id ? flights.get(id) : undefined;
    if (f) {
      opened.current = f.id;
      void load(f.id).then((d) => { if (opened.current === f.id) { setDraft(d); follow(f); } });
      return;
    }
    recoverLost({ slug, serverMode, mine, load, refresh }, setRecovered);
  }, [mine]); // eslint-disable-line react-hooks/exhaustive-deps -- once per person, when the page arrives

  // Resolves to the draft, or null when it could not be opened.
  const open = useCallback(async (id: string): Promise<DraftView | null> => {
    abort.current?.abort();
    setError(""); setSending(null);
    opened.current = id;
    watching.set(mine, id);
    const d = await load(id);
    if (opened.current !== id) return d;
    setDraft(d); setLive(fromView(d));
    const f = flights.get(id);
    if (f) follow(f);
    // eslint-disable-next-line nextup/no-inline-strings -- English only since before it moved here; belongs in the catalog
    if (!d) { setError("That draft could not be opened."); return null; }
    // The suggested answers are worked out on the server, where the company's goals and routes are.
    if (d.status !== "draft" || local) return d;
    const r = await ideaRepliesAction({ slug, id: d.id, turns: d.turns.map(({ role, text }) => ({ role, text })), affected: d.affected, attachments: d.attachments });
    if (r.ok && opened.current === id) setLive((l) => (l ? { ...l, replies: r.data.replies } : l));
    return d;
  }, [slug, local, mine, load, follow]);

  const startNew = useCallback(() => {
    abort.current?.abort();
    opened.current = null;
    watching.delete(mine);
    setDraft(null); setLive(null); setSending(null); setError(""); setEvalRun(null);
  }, [mine]);

  // One message (studioTurn.ts), with the studio as it was when it was sent.
  const send = useCallback((text: string, meta: { affected: string[]; attachments: number; skip?: string[] }): Promise<Sent> => sendTurn({
    draft, sending, slug, serverMode, local, mine, refresh, load, learned, opened, abort,
    setError, setEvalRun, setSending, setLive, setDraft, setThreshold,
  }, text, meta), [draft, sending, slug, serverMode, local, mine, refresh, load]);

  // The static demo only: prepared turns added to the open draft in one go, each reply scored as if the
  // conversation had been had one message at a time (the demo controls' "Full conversation").
  const addScripted = useCallback((steps: readonly { say: string; reply: string }[]) => {
    if (!local || serverMode || !draft || sending || !steps.length) return;
    const meta = { affected: draft.affected, attachments: draft.attachments };
    const history = draft.turns.map(({ role, text }) => ({ role, text }));
    const added: { role: "user" | "assistant"; text: string; overall?: number }[] = [];
    let b = scoreDraft({ turns: history, ...meta }, local);
    for (const s of steps) {
      history.push({ role: "user", text: s.say });
      b = scoreDraft({ turns: history, ...meta }, local);
      history.push({ role: "assistant", text: s.reply });
      added.push({ role: "user", text: s.say }, { role: "assistant", text: s.reply, overall: b.overall });
    }
    localDrafts.addTurns(mine, draft.id, added, { title: draft.title || ideaFromTurns(history).title, overall: b.overall, scores: b.parts });
    const d = localDrafts.get(mine, draft.id);
    setDraft(d); setLive(fromView(d));
    void refresh();
  }, [local, serverMode, draft, sending, mine, refresh]);

  const save = useCallback(async (meta: Meta) => {
    if (!draft) return true;
    const ok = serverMode ? (await saveIdeaDraftAction({ slug, id: draft.id, ...meta })).ok : localDrafts.saveMeta(mine, draft.id, meta);
    if (ok) {
      setDraft((d) => (d ? { ...d, ...meta, updatedAt: new Date().toISOString() } : d));
      void refresh();
    }
    return ok;
  }, [draft, slug, serverMode, mine, refresh]);

  const discard = useCallback(async () => {
    if (!draft) { startNew(); return; }
    const ok = serverMode ? (await discardIdeaDraftAction({ slug, id: draft.id })).ok : localDrafts.discard(mine, draft.id);
    if (ok) { startNew(); void refresh(); }
  }, [draft, slug, serverMode, mine, refresh, startNew]);

  // Asks for the publish; the page appends case.raised with `caseId` only when this says yes. In server mode that
  // case.raised publishes the draft; the local demo marks it here, as its raise cannot be refused.
  // Then asks the brain for the routing row (null where the stack has none or it did not answer).
  const publish = useCallback(async (caseId: string): Promise<{ ok: true; title: string; body: string; brain: BrainProposal | null } | { ok: false; reason: string }> => {
    // eslint-disable-next-line nextup/no-inline-strings -- English only since before it moved here; belongs in the catalog
    if (!draft) return { ok: false, reason: "Write the idea first." };
    const withBrain = async (title: string, body: string) =>
      ({ ok: true as const, title, body, brain: local ? null : await brainProposalAction({ slug, title, body }).catch(() => null) });
    if (serverMode) {
      const r = await publishIdeaDraftAction({ slug, id: draft.id, caseId });
      if (!r.ok) return { ok: false, reason: r.error };
      void refresh();
      return withBrain(r.data.title, r.data.body);
    }
    const idea = ideaFromTurns(draft.turns);
    const title = draft.title || idea.title;
    localDrafts.publish(mine, draft.id, caseId, { title, overall: draft.overall, scores: draft.scores });
    void refresh();
    return withBrain(title, idea.body);
  }, [draft, slug, serverMode, local, mine, refresh]);

  const overall = live?.overall ?? draft?.overall ?? 0;
  return { drafts, threshold, draft, live, sending, evalRun, error, loaded, overall, recovered, setRecovered, open, startNew, send, addScripted, save, discard, publish, setError };
}
