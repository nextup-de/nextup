"use client";
// The one input sheet. One modal serves every action that needs input: a reason (pick one), a
// line of text, or a set of people. `kind` decides which parts show and what confirming does.
// Port of sheetVals() in legacy/demo/js/dashboard.js. Views open it via ctx.openSheet(kind, id).
import { useAct, useSheet, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import type { Me, SeatRow } from "@/features/auth/identity";
import { askSheet, passSheet } from "@/features/cases/sheets";
import type { Route } from "@/features/demo/types";
import type { T } from "@/i18n";
import { useT } from "@/i18n/client";
import styles from "./InputSheet.module.css";
import { LOOP_SHEETS, LoopSheet } from "./LoopSheets";
import { ModelSheet, type Model, type Option } from "./ModelSheet";
import { NoSheet } from "./NoSheet";

/**
 * The seats a case can be handed to: the route's owner and deputy first, then the other routes' owners (the team
 * leaders), each once, never a seat of the person handing it over. The id is the seat id, the label is the seat's label.
 */
export function handCandidates(
  route: Route | null, routes: readonly Route[], seats: readonly SeatRow[], me: Me, t: T, deptName: (id: string) => string,
): Option[] {
  const out: Option[] = [];
  const add = (seatId: string | null | undefined, sub: string) => {
    if (!seatId || me.seatIds.includes(seatId) || out.some((x) => x.id === seatId)) return;
    const seat = seats.find((s) => s.id === seatId);
    if (seat) out.push({ id: seat.id, label: seat.label, sub });
  };
  if (route) {
    add(route.ownerSeatId, t("shell.handOwner", { role: route.owner.role, dept: deptName(route.owner.dept) }));
    add(route.deputySeatId, route.ownerSeatId && me.seatIds.includes(route.ownerSeatId) ? t("shell.handDeputyYours") : t("shell.handDeputy"));
  }
  routes.forEach((r) => add(r.ownerSeatId, r.owner.role + " · " + deptName(r.owner.dept)));
  return out;
}
/** The pass sheet's pseudo-option "Not mine"; a seat id is never this. */
const BACK = "back";
const UP = "__up__"; // the hand sheet's Send up option

export function InputSheet() {
  const { seed, S, deptName, flag } = useWorkspace();
  const { me, role } = useViewer();
  const act = useAct();
  const { closeSheet, showToast, openSheet } = useShell();
  const sheet = useSheet();
  const t = useT();
  if (!sheet) return null;
  // The discussion stage and the yes that opens a project have sheets of their own.
  if ((LOOP_SHEETS as readonly string[]).includes(sheet.kind)) return <LoopSheet />;
  const c = S.cases.find((x) => x.id === sheet.id), i = S.ideas.find((x) => x.id === sheet.id);
  const text = (sheet.text || "").trim();
  const done = (msg: string) => { closeSheet(); showToast(msg); };

  let m: Model | null = null;
  if (sheet.kind === "no" && c) {
    return <NoSheet key={c.id} c={c} />;
  } else if (sheet.kind === "ask" && c) {
    const ok = text.length >= 4;
    // From the second question on: several questions are a discussion.
    const discuss = askSheet(c, { discussion: flag("discussion") }).discussFirst;
    m = {
      // Send back (Paper "KEEP · Inbox idea · send back"): the raiser gets the reason, may change the idea and send it again; done steps stay.
      eyebrow: t("shell.askEyebrow", { from: c.from }), title: "", sub: t("shell.askSub"),
      extra: discuss ? (
        <div className={styles.discussLine} data-testid="ask-discuss-first">
          <span>{t("shell.askDiscussLine")}</span>
          <button type="button" className={styles.discussBtn} onClick={() => openSheet("discuss", c.id)}>{t("shell.askDiscussButton")}</button>
        </div>
      ) : undefined,
      textLabel: t("shell.yourQuestion"), placeholder: t("shell.askPlaceholder"),
      ok, primaryLabel: ok ? t("shell.askSend") : t("shell.typeQuestion"), primaryKind: "primary",
      onConfirm: () => { if (!ok) return; act.ask(c.id, text); done(t("shell.askDone", { from: c.from })); },
    };
  } else if (sheet.kind === "reply" && c && c.question) {
    const ok = text.length >= 2, qBy = c.question.by;
    m = {
      eyebrow: t("shell.replyEyebrow", { by: qBy }), title: t("shell.replyTitle", { text: c.question.text || t("shell.replyOneQuestion") }), sub: t("shell.replySub", { by: qBy }),
      textLabel: t("shell.yourAnswer"), placeholder: t("shell.replyPlaceholder"),
      ok, primaryLabel: ok ? t("shell.replySend") : t("shell.replyType"), primaryKind: "accent",
      onConfirm: () => { if (!ok) return; act.answer(c.id, text); done(t("shell.replyDone", { by: qBy })); },
    };
  } else if (sheet.kind === "hand" && c) {
    const route = c.route;
    const cands = handCandidates(route, seed.routes, seed.seats, me, t, deptName);
    const input = { seatId: sheet.picked === BACK || sheet.picked === UP ? null : sheet.picked, back: sheet.picked === BACK, up: sheet.picked === UP, why: text };
    const pass = passSheet(c, me, role === "manager", S.day, { seats: seed.seats, routes: seed.routes, roles: seed.roles }, input);
    const notMine = pass.notMine ? { id: BACK, label: t("shell.handNotMine"), sub: t("shell.handNotMineSub", { from: pass.notMine.from }) } : null;
    // Send up (Paper "Inbox · Pass on dialog"): to the seat above the desk, for when it is bigger than the team.
    const upOption = pass.upChoice ? { id: UP, label: t("shell.handUpOption", { name: pass.upChoice.label }), sub: t("shell.handUpOptionSub") } : null;
    const pickedLabel = sheet.picked === BACK ? pass.notMine?.from ?? "" : sheet.picked === UP ? pass.upChoice?.label ?? "" : cands.find((x) => x.id === sheet.picked)?.label ?? "";
    const why = text.length >= 8;
    if (pass.mode === "up" && sheet.picked !== UP) {
      // After two passes by people: no seat list, it goes to the seat above the desk (the server sets the seat).
      m = {
        eyebrow: t("shell.handUpEyebrow"), title: "", sub: t("shell.handUpSub", { from: c.from }),
        extra: <div className={styles.hint} data-testid="hand-up-line">{pass.up?.label ? t("shell.handUpTo", { name: pass.up.label }) : t("shell.handUpAbove")}</div>,
        textLabel: t("shell.handWhy"), placeholder: t("shell.handUpPlaceholder"),
        ok: pass.ok, primaryLabel: pass.ok ? t("shell.handSendUp") : t("shell.handSayWhy"), primaryKind: "accent",
        onConfirm: () => { const payload = pass.payload(); if (!payload) return; act.pass(c.id, payload); done(t("shell.handDoneUp", { from: c.from })); },
      };
    } else {
      // A pass needs a reason: the person receiving it and the one who raised it both read it.
      const picked = !!sheet.picked;
      m = {
        eyebrow: t("shell.handEyebrow"), title: "", sub: t("shell.handSub", { from: c.from }),
        options: [...(notMine ? [notMine] : []), ...(upOption ? [upOption] : []), ...cands], textLabel: t("shell.handWhy"), placeholder: t("shell.handPlaceholder"),
        ok: pass.ok, primaryLabel: !picked ? t("shell.handPick") : !why ? t("shell.handSayWhy") : pass.mode === "up" ? t("shell.handSendUp") : t(pass.mode === "back" ? "shell.handSendBack" : "shell.handPassTo", { name: pickedLabel }), primaryKind: "accent",
        onConfirm: () => { const payload = pass.payload(); if (!payload) return; act.pass(c.id, payload); done(t(pass.mode === "up" ? "shell.handDoneUp" : pass.mode === "back" ? "shell.handDoneBack" : "shell.handDone", { name: pickedLabel, from: c.from })); },
      };
    }
  } else if (sheet.kind === "assign" && i) {
    const funded = i.status === "Unfunded";
    const names: string[] = [];
    const add = (n: string | undefined) => { if (n && n !== "—" && n !== "Anonymous" && !names.includes(n)) names.push(n); };
    i.team.forEach(add);
    const p = S.problems.find((x) => x.id === i.problem);
    seed.routes.filter((r) => p && p.depts.includes(r.owner.dept)).forEach((r) => { add(r.owner.name); add(r.deputy); });
    seed.buddies.forEach((b) => add(b.name));
    const ok = sheet.people.length > 0, n = sheet.people.length;
    m = {
      eyebrow: funded ? t("shell.fundEyebrow") : t("shell.approveEyebrow"), title: i.title,
      sub: (funded ? t("shell.fundLead") : t("shell.approveLead")) + t("shell.assignSub"),
      peopleNames: names, textLabel: t("shell.assignTextLabel"),
      placeholder: funded ? t("shell.fundPlaceholder") : t("shell.approvePlaceholder"),
      ok, primaryLabel: ok ? t(funded ? "shell.fundWith" : "shell.approveWith", { count: n }) : t("shell.assignPickOne"), primaryKind: "accent",
      onConfirm: () => { if (!ok) return; (funded ? act.fund : act.approve)(i.id, sheet.people, text); done(t(funded ? "shell.fundDone" : "shell.approveDone", { names: sheet.people.join(", "), count: n })); },
    };
  } else if (sheet.kind === "askIdea" && i) {
    const to = i.team[0] === "—" ? t("shell.theProposer") : i.team[0];
    const ok = text.length >= 4;
    m = {
      eyebrow: t("shell.askIdeaEyebrow"), title: i.title, sub: t("shell.askIdeaSub", { to }),
      textLabel: t("shell.yourQuestion"), placeholder: t("shell.askIdeaPlaceholder"),
      ok, primaryLabel: ok ? t("shell.askIdeaSend", { to }) : t("shell.typeQuestion"), primaryKind: "primary",
      onConfirm: () => { if (!ok) return; act.askIdea(i.id, text); done(t("shell.askIdeaDone", { title: i.title, to })); },
    };
  }
  if (!m) return null;

  return <ModelSheet m={m} />;
}
