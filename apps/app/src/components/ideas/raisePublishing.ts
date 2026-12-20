"use client";
// The raise page's way out (Raise.tsx): the last look, NextUp finding the desks, and publishing to the one the
// author picks (RaisePublish.tsx). Made each render from that render's state, like the page's other handlers.
import { newId } from "@/features/cases/events";
import { evaluate } from "@/features/evaluate";
import { audienceOf } from "@/features/ideas/audience";
import { choosesPosting } from "@/features/ideas/posting";
import { briefOfDoc, type IdeaDoc } from "@/features/ideas/finalize";
import { routingTextHash, type ShownProposal } from "@/features/ideas/drafts";
import { DEMO_CASE } from "@/features/ideas/demo-script";
import { formatDate } from "@/i18n/format";
import { seatAboveRole } from "@/features/cases/sheets";
import type { CaseProposal } from "@/features/cases/events/case";
import { desksFor, type Desk } from "@/features/ideas/desks";
import { answeringDesk } from "@/features/overload/answer";
import { raiseTarget } from "@/features/ideas/raise-actions";
import { addWorkdays } from "@/features/clock/calendar";
import { saveShots, shrinkImage } from "@/lib/shots";
import { saveRaised } from "@/lib/raised";
import { brainProposalAction } from "@/server/actions/brain";
import { track } from "@/lib/test-analytics";
import type { Work } from "./RaisePublish";
import type { Look } from "./PublishPreview";
import { bodyOf, lookOf } from "./raiseLook";
import type { View } from "./raisePage";
import type { RaiseCtx } from "./useRaisePage";

const MAX_SHOTS = 4; // screenshots kept with the case in this browser (lib/shots.ts)
const sizeOf = (bytes: number) => (bytes > 1e6 ? (bytes / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1e3)) + " KB");

type Inputs = { mine: Look | null; shownLook: Look | null; finalDoc: IdeaDoc; cats: string[] };

export function raisePublishing(r: RaiseCtx, { mine, shownLook, finalDoc, cats }: Inputs) {
  const { t, locale, script, seed, S, role, act, f, tenant, showToast, serverMode, studio, draft, who, nav, busy, setBusy, published, pubStep, setPubStep,
    setPubWork, setSent, prepping, setPrepping, setMenu, setSb, setLooks, said, idea, affected, myFiles, extras, scripted, postsByName, follows, shownRouting } = r;
  // A screen of the open idea: a new entry in the browser's history, so back returns to the one before.
  const go = (v: View) => nav({ view: v });

  // One step of the work, said in the button while it runs: the label and the orb's mode, the real work,
  // and a short minimum so each step can be read.
  const step = async <T,>(set: (w: Work) => void, label: string, orb: Work["orb"], work: () => Promise<T> | T, min: number): Promise<T> => {
    set({ label, orb });
    const [v] = await Promise.all([Promise.resolve().then(work), new Promise((r) => setTimeout(r, min))]);
    return v;
  };

  const setLook = (l: Look) => { if (draft) setLooks((x) => ({ ...x, [draft.id]: l })); };
  const openLook = () => {
    if (!draft || busy || published || pubStep || prepping) return;
    setMenu(null);
    track("publish_clicked", { exchanges: said });
    if (!mine) setLook(lookOf(r));
    setSb((x) => (x === "open" ? "auto" : x)); // on a phone the drawer closes, so the window is what shows
    // A second of placeholder first, while NextUp lays it out; then the last look, with Choose a desk.
    setPrepping(true);
    setTimeout(() => { setPrepping(false); nav({ view: "preview" }); }, 1000);
  };

  // Who really answers a raise to this desk (plan OVL, D25): known where the page holds the company's reduced state (server mode); the demo keeps today's line.
  // The page never waits on it: where working it out fails, the desk is offered as it is, without an answer.
  const answerOf = (d: Desk) => {
    if (!serverMode) return undefined;
    try {
      return answeringDesk(S, d.routeId, S.day, (roleId) => seatAboveRole(seed.seats ?? [], seed.roles ?? [], roleId)?.id ?? null);
    } catch {
      return undefined;
    }
  };
  const withAnswer = (d: Desk): Desk => {
    const answer = answerOf(d);
    return answer ? { ...d, answer: { why: answer.why, names: answer.names } } : d;
  };

  // "Publish idea": the button says what NextUp does - reads the idea, asks the router, checks the org
  // chart, lists the desks - then the author picks where it goes (RaisePublish.tsx).
  const askDesk = async () => {
    if (!draft || busy || published || pubStep) return;
    setMenu(null); setSent(null);
    shownRouting.current = null;
    const text = await step(setPubStep, t("ideas.pageStepReading"), "working", () => (mine ? mine.title + "\n\n" + bodyOf(mine) : idea.text), 450);
    const brain = await step(setPubStep, t("ideas.pageStepRouter"), "searching", () => (script ? null : brainProposalAction({ slug: tenant.slug, title: idea.title, body: idea.body }).catch(() => null)), 650);
    await step(setPubStep, t("ideas.pageStepOrg"), "connecting", () => null, 500);
    const plan = await step(setPubStep, t("ideas.pageStepRanking"), "weaving", () => {
      const proposal = evaluate({ kind: "idea", text, affected, attachments: myFiles.length, who }, { ...seed, cases: S.cases }, brain).payload.proposal;
      // The routing the author is about to see, with the fingerprint of the title and body it was made for: the raise sends both (plan REM, R1).
      if (mine && !script) shownRouting.current = { proposal, hash: routingTextHash(mine.title.trim(), bodyOf(mine)) };
      const desks = desksFor({ text, routes: seed.routes, seats: seed.seats, proposal, myDept: who.line.split(",")[0].trim(), affected, spendLimitEur: seed.spend?.limitEur ?? null }, locale);
      return { desks: desks.map(withAnswer), aiOff: proposal.source === "keywords" };
    }, 450);
    setPubStep(plan);
  };

  // When the desk owes an answer: the company's promise days on the working-day calendar (the demo counts days as the page does).
  const dueLabel = () => seed.clock.mode === "workdays"
    ? formatDate(locale, new Date(addWorkdays(new Date().toISOString().slice(0, 10), seed.promiseDays, seed.clock.calendar) + "T12:00:00Z"), "dayMonth")
    : f(S.day + seed.promiseDays);

  const publish = async (to: Desk) => {
    if (!draft || busy || published) return;
    track("recipient_chosen", { recommended: to.recommended, proposedBy: to.proposedBy ?? "none" });
    setBusy(true);
    const caseId = newId("c");
    const r = await step(setPubWork, t("ideas.pageStepChecking"), "solving", () => studio.publish(caseId), 500);
    if (!r.ok) { setBusy(false); setPubWork(null); setPubStep(null); showToast(r.reason); return; }
    // The server said yes: raise it now, on the desk the author chose. The router's own proposal stays
    // in the payload, so the decision log can compare it with where the case went.
    // The author's last look wins: its title and body are what the receiver reads.
    const title = mine?.title.trim() || r.title;
    const e = evaluate({ kind: "idea", text: title, context: r.body, affected, attachments: myFiles.length, who, ...audienceOf(extras) }, { ...seed, cases: S.cases }, r.brain);
    // The demo script's case carries its main points instead of the raw conversation.
    const made = scripted ? DEMO_CASE : { body: r.body, upside: e.payload.upside };
    const body = mine ? bodyOf(mine) : made.body;
    // The routing the author saw goes with the raise, with the fingerprint of its text: the server keeps it when the text is the same, else it asks again (plan REM, R1).
    const shown = shownRouting.current;
    const proposal: ShownProposal | CaseProposal | undefined = shown && shown.hash === routingTextHash(title, body) ? { ...shown.proposal, textHash: shown.hash } : e.payload.proposal;
    // The raise publishes the draft with it, or neither (Q1.11): refused, the draft stays open and the toast says why.
    const raised = await step(setPubWork, t("ideas.pageStepRaising", { name: to.title }), "composing", () => act.raiseDraft({ ...e.payload, proposal, ...(choosesPosting({ role, name: who.name, handle: who.handle ?? null }) ? { asName: postsByName } : {}), title, body, upside: made.upside, assignee: seed.routes.find((r) => r.id === to.routeId)?.owner.name ?? e.payload.assignee, routeId: raiseTarget(to).routeId ?? e.payload.routeId, ...(follows ? { follows: follows.id } : {}) }, caseId, draft.id), 600);
    if (!raised.ok) { setBusy(false); setPubWork(null); setPubStep(null); return; }
    // Everything the raise page worked out goes with the case: the document, the dials, every file (not only the images).
    saveRaised(tenant.slug, caseId, briefOfDoc({ ...finalDoc, receiver: to.title }, {
      files: myFiles.map((f) => ({ name: f.name, size: f.file.size ? sizeOf(f.file.size) : "" })), affected, categories: cats, receiverRole: to.title, depts: seed.depts, people: seed.people,
    }, locale));
    const images = myFiles.filter((f) => f.img).slice(0, MAX_SHOTS);
    if (images.length) {
      const kept = await step(setPubWork, t("ideas.pageStepShots"), "working", async () => {
        const shots = await Promise.all(images.map((f) => shrinkImage(f.file).catch(() => null)));
        return saveShots(tenant.slug, caseId, shots.filter((x) => x !== null));
      }, 400);
      if (!kept) showToast(t("ideas.pageToastShotsFull"));
    }
    setBusy(false); setPubWork(null);
    setSent({ role: to.title, names: to.answer?.names ?? to.holders, deputies: to.deputies, date: dueLabel(), why: to.answer?.why, nobody: to.answer === null && answerOf(to) === null }); // the window stays, now saying who owes an answer by when; `nobody`: it is known that nobody can answer, not that working it out failed
    go("chat"); // published: back to the conversation, where the case is offered
    void studio.open(draft.id);
  };

  // The last look confirmed ("Choose a desk"): the window closes and NextUp proposes the desks.
  const confirmLook = () => {
    if (!draft) return;
    if (!mine && shownLook) setLook(shownLook);
    go("chat");
    void askDesk();
  };

  return { go, setLook, openLook, withAnswer, publish, confirmLook };
}
