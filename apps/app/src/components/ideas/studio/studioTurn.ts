"use client";
// One message of the idea studio (useIdeaStudio.ts): make sure a draft exists, stream the score and the
// coach, then reload the draft. Also the messages on their way, which outlive the page that sent them, and the
// one a reload lost.
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { BenchmarkContext, BenchmarkPart } from "@/features/ideas/benchmarks";
import { DEFAULT_PUBLISH_THRESHOLD, deltas } from "@/features/ideas/benchmarks";
import type { KnownCase } from "@/features/evaluate";
import type { Reply } from "@/features/ideas/replies";
import type { DraftView } from "@/features/ideas/drafts";
import { coachMock, ideaFromTurns } from "@/features/ideas/coach";
import { SCRIPT_THINK_MS, scriptReply } from "@/features/ideas/demo-script";
import { scoreDraft } from "@/features/ideas/drafts";
import { withoutSkipped } from "@/features/ideas/raise";
import type { Reading } from "@/features/ideas/reading";
import type { Coach, Phase, Progress, Timings } from "@/features/ideas/progress";
import { DEFAULT_TIMINGS, finished, learn, startProgress } from "@/features/ideas/progress";
import { localDrafts } from "@/components/ideas/studio/localDrafts";
import { dataOrNull } from "@/server/actions/result";
import { createIdeaDraftAction, discardIdeaDraftAction, saveIdeaDraftAction } from "@/server/actions/ideas";
import type { EvalRun, Live, Recovered, Sending, Sent } from "@/components/ideas/studio/useIdeaStudio";

// How long each phase took here before, so the orb's bars and "seconds left" follow this company's real waits.
const TIMINGS_KEY = "nextup:eval-timings";
const readTimings = (): Timings => {
  try { const v = localStorage.getItem(TIMINGS_KEY); return v ? { ...DEFAULT_TIMINGS, ...(JSON.parse(v) as Timings) } : { ...DEFAULT_TIMINGS }; } catch { return { ...DEFAULT_TIMINGS }; }
};
const writeTimings = (t: Timings) => { try { localStorage.setItem(TIMINGS_KEY, JSON.stringify(t)); } catch { /* private window: the defaults next time */ } };

type ScoresEvent = { overall: number; parts: BenchmarkPart[]; sameAs: KnownCase | null; threshold: number; delta: Live["delta"]; replies?: Reply[]; reading?: Reading | null };

// A message on its way, which can take half a minute with a model. It outlives the page that sent it: leave and
// come back and the page finds it here, shows it as still on its way and reloads the draft when it lands.
export type Flight = { id: string; text: string; landed: Promise<void> };
export const flights = new Map<string, Flight>(); // by draft
export const watching = new Map<string, string>(); // this person -> the draft their page had open
// A reload cuts the answer off and the turn is only stored with it, so the message waits here (this tab only)
// until it landed, for the next load to put it back in the box.
const PENDING = (mine: string) => "nextup.ideas.pending." + mine;
let unloading = false, watchingUnload = false; // the reload itself fails the open request: that message is still to be put back
const pending = {
  keep(mine: string, p: { id: string; text: string }) {
    if (!watchingUnload) { watchingUnload = true; window.addEventListener("beforeunload", () => { unloading = true; }); }
    try { window.sessionStorage.setItem(PENDING(mine), JSON.stringify(p)); } catch { /* blocked: only this safety net goes */ }
  },
  clear(mine: string) { if (unloading) return; try { window.sessionStorage.removeItem(PENDING(mine)); } catch { /* as above */ } },
  take(mine: string): { id: string; text: string } | null {
    try {
      const raw = window.sessionStorage.getItem(PENDING(mine));
      window.sessionStorage.removeItem(PENDING(mine));
      return raw ? (JSON.parse(raw) as { id: string; text: string }) : null;
    } catch { return null; }
  },
};

// A reload lost its message: put it back in the box, and drop the draft it started if it was the idea itself.
export function recoverLost(
  { slug, serverMode, mine, load, refresh }: Pick<TurnCtx, "slug" | "serverMode" | "mine" | "load" | "refresh">,
  setRecovered: (r: Recovered) => void,
) {
  const p = pending.take(mine);
  if (!p) return;
  void load(p.id).then(async (d) => {
    if (d?.turns.some((x) => x.role === "user" && x.text === p.text)) return; // it landed before the reload
    const first = !d || !d.turns.length;
    if (first && d) { if (serverMode) await discardIdeaDraftAction({ slug, id: p.id }); else localDrafts.discard(mine, p.id); void refresh(); }
    setRecovered({ text: p.text, first });
  });
}

/** What one message needs from the studio: its state when it was sent, the refs it shares and the setters. */
export type TurnCtx = {
  draft: DraftView | null; sending: Sending; slug: string; serverMode: boolean; local: BenchmarkContext | null; mine: string;
  refresh: () => Promise<void>; load: (id: string) => Promise<DraftView | null>;
  learned: RefObject<Timings | null>; opened: RefObject<string | null>; abort: RefObject<AbortController | null>;
  setError: Dispatch<SetStateAction<string>>; setEvalRun: Dispatch<SetStateAction<EvalRun | null>>;
  setSending: Dispatch<SetStateAction<Sending>>; setLive: Dispatch<SetStateAction<Live | null>>;
  setDraft: Dispatch<SetStateAction<DraftView | null>>; setThreshold: Dispatch<SetStateAction<number>>;
};
type TurnMeta = { affected: string[]; attachments: number; skip?: string[] };
type History = { role: "user" | "assistant"; text: string }[];
type Tracker = ReturnType<typeof evalTracker>;
type Answer = { scores: ScoresEvent | null; reply: string };

// One message: make sure a draft exists, stream the score and the coach, then reload the draft.
export async function sendTurn(c: TurnCtx, text: string, meta: TurnMeta): Promise<Sent> {
  const { draft, sending, slug, serverMode, local, mine, refresh, load, opened, abort, setError, setEvalRun, setSending, setDraft } = c;
  const t = text.trim();
  if (t.length < 3 || sending) return "dropped";
  setError("");
  const tr = evalTracker(c);
  tr.show();
  let id = draft?.id ?? null;
  if (!id) {
    id = serverMode ? (dataOrNull(await createIdeaDraftAction({ slug }))?.id ?? null) : localDrafts.create(mine);
    // eslint-disable-next-line nextup/no-inline-strings -- English only since before it moved here; belongs in the catalog
    if (!id) { setEvalRun(null); setError("Could not start a draft. Sign in again and retry."); return "failed"; }
    if (serverMode && (meta.affected.length || meta.attachments)) await saveIdeaDraftAction({ slug, id, affected: meta.affected, attachments: meta.attachments });
    else if (!serverMode) localDrafts.saveMeta(mine, id, meta);
  }
  const history = (draft?.turns ?? []).map(({ role, text: x }) => ({ role, text: x }));
  tr.begin("score");
  setSending({ text: t, reply: "" });
  const draftId = id;
  tr.belongTo(draftId);
  opened.current = draftId;
  watching.set(mine, draftId);
  const here = () => opened.current === draftId; // still the draft on screen: what comes in may show
  let land = () => {};
  flights.set(draftId, { id: draftId, text: t, landed: new Promise<void>((done) => { land = done; }) });
  if (!local) pending.keep(mine, { id: draftId, text: t });
  const off = () => { flights.delete(draftId); pending.clear(mine); land(); };
  const ctl = (abort.current = new AbortController());
  let scores: ScoresEvent | null = null, reply = "";
  if (local) {
    const answer = await localReply(c, local, { t, history, meta, ctl, tr });
    if (!answer) { off(); return "dropped"; }
    ({ scores, reply } = answer);
  } else try {
    ({ scores, reply } = await streamReply(c, { t, id, history, meta, here, tr }));
  } catch (e) {
    off();
    if (!here()) return "failed";
    setEvalRun(null);
    setSending(null);
    // eslint-disable-next-line nextup/no-inline-strings -- English only since before it moved here; belongs in the catalog
    setError((e as Error).message || "The coach could not answer just now.");
    // A first message's draft stays open, so sending it again does not start another.
    if (!draft) setDraft(await load(draftId));
    return "failed";
  }
  // The local demo stores the turn itself; the server already did in server mode.
  if (!serverMode && scores) {
    const turns = [...history, { role: "user" as const, text: t }];
    localDrafts.addTurns(mine, id, [{ role: "user", text: t }, { role: "assistant", text: reply, overall: scores.overall, reading: scores.reading ?? null }],
      { title: ideaFromTurns(turns).title, overall: scores.overall, scores: scores.parts });
  }
  const d = await load(draftId);
  off();
  if (here()) { setDraft(d); setSending(null); setEvalRun(null); }
  void refresh();
  return "ok";
}

// The evaluation, phase by phase as the work really happens: each phase begins when the one before has
// answered, and the time it took teaches the next wait (features/ideas/progress).
function evalTracker({ learned, opened, setEvalRun }: TurnCtx) {
  const clock = () => performance.now();
  const times = (learned.current ??= readTimings());
  let run = startProgress(clock()), coachDone = false;
  let runFor: string | null = null; // the draft this evaluation belongs to, once it has one
  const show = () => { if (runFor === null || opened.current === runFor) setEvalRun({ progress: run, timings: learned.current ?? times }); };
  const begin = (phase: Phase, patch: Partial<Progress> = {}) => {
    const now = clock(), done = finished(run, phase, now);
    if (done) learned.current = learn(learned.current ?? times, done.phase, run.coach, done.ms);
    run = { ...run, ...patch, at: run.at[phase] === undefined ? { ...run.at, [phase]: now } : run.at };
    show();
  };
  const answered = () => {
    if (coachDone || run.at.coach === undefined) return;
    coachDone = true;
    learned.current = learn(learned.current ?? times, "coach", run.coach, clock() - run.at.coach);
    writeTimings(learned.current);
  };
  const belongTo = (draftId: string) => { runFor = draftId; };
  const coach = (by: Coach) => { run = { ...run, coach: by }; show(); };
  return { show, begin, answered, belongTo, coach };
}

// The static demo: scored here, answered after a short pause, so it reads like a reply being written. Null: paused.
async function localReply({ setLive }: TurnCtx, local: BenchmarkContext, a: { t: string; history: History; meta: TurnMeta; ctl: AbortController; tr: Tracker }): Promise<Answer | null> {
  const { t, history, meta, ctl, tr } = a;
  const prev = history.some((x) => x.role === "user") ? scoreDraft({ turns: history, affected: meta.affected, attachments: meta.attachments }, local) : null;
  const now = scoreDraft({ turns: [...history, { role: "user", text: t }], affected: meta.affected, attachments: meta.attachments }, local);
  const scores = { overall: now.overall, parts: now.parts, sameAs: now.sameAs, threshold: DEFAULT_PUBLISH_THRESHOLD, delta: prev ? deltas(prev, now) : null };
  setLive({ parts: now.parts, overall: now.overall, delta: scores.delta, sameAs: now.sameAs, replies: [], reading: null });
  tr.begin("coach", { coach: "offline", overall: now.overall, threshold: DEFAULT_PUBLISH_THRESHOLD, similar: now.sameAs?.title ?? null });
  await new Promise((done) => setTimeout(done, SCRIPT_THINK_MS));
  if (ctl.signal.aborted) return null;
  tr.answered();
  return { scores, reply: scriptReply(history, t) ?? coachMock(prev, withoutSkipped(now, meta.skip ?? []), DEFAULT_PUBLISH_THRESHOLD, t, 0) };
}

// The server: the turn route streams the scores, which coach answers, its suggested answers and the reply.
async function streamReply(c: TurnCtx, a: { t: string; id: string; history: History; meta: TurnMeta; here: () => boolean; tr: Tracker }): Promise<Answer> {
  const { slug, serverMode, setSending, setLive, setThreshold } = c;
  const { t, id, history, meta, here, tr } = a;
  let scores: ScoresEvent | null = null, reply = "";
  const res = await fetch(`/api/${encodeURIComponent(slug)}/ideas/turn`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: t, draftId: serverMode ? id : undefined, history, affected: meta.affected, attachments: meta.attachments, skip: meta.skip ?? [] }),
  });
  if (!res.ok || !res.body) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? "The coach could not answer just now.");
  }
  await readEvents(res.body, (event, data) => {
    if (event === "status") {
      // Which step the brain is on, for the words beside the dots.
      const step = data.step === "coaching" ? "coaching" : "reading";
      if (here()) setSending((s) => (s ? { ...s, step } : s));
    } else if (event === "scores") {
      scores = data as unknown as ScoresEvent;
      setThreshold(scores.threshold);
      if (here()) setLive({ parts: scores.parts, overall: scores.overall, delta: scores.delta, sameAs: scores.sameAs, replies: scores.replies ?? [], reading: scores.reading ?? null });
      tr.begin("coach", { overall: scores.overall, threshold: scores.threshold, similar: scores.sameAs?.title ?? null });
    } else if (event === "stage") {
      // Which coach is answering - the brain, the model, or the offline one - so the wait is said and timed as its own.
      const by = data.by;
      if (by === "brain" || by === "model" || by === "offline") tr.coach(by as Coach);
    } else if (event === "replies") {
      // The brain's own suggested answer arrives with its reply, after the scores.
      const replies = (data.replies ?? []) as Reply[];
      if (here()) setLive((l) => (l ? { ...l, replies } : l));
    } else if (event === "text") {
      tr.answered();
      reply = String(data.text ?? "");
      if (here()) setSending((s) => (s ? { ...s, reply } : s));
    } else if (event === "error") throw new Error(String(data.message ?? ""));
  });
  return { scores, reply };
}

// The server-sent events of a response body, one call per complete event.
async function readEvents(body: NonNullable<Response["body"]>, on: (event: string, data: Record<string, unknown>) => void) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let cut: number;
    while ((cut = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, cut);
      buf = buf.slice(cut + 2);
      const event = block.match(/^event: (.+)$/m)?.[1];
      const raw = block.match(/^data: (.+)$/m)?.[1];
      if (!event || !raw) continue;
      on(event, JSON.parse(raw) as Record<string, unknown>);
    }
  }
}
