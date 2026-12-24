"use client";
// The one input sheet. One modal serves every action that needs input: a reason (pick one), a
// line of text, or a set of people. `kind` decides which parts show and what confirming does.
// Port of sheetVals() in legacy/demo/js/dashboard.js. Views open it via ctx.openSheet(kind, id).
import { useAct, useSheet, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import type { Sheet } from "@/components/workspace/types";
import type { Me, SeatRow } from "@/features/auth/identity";
import type { ReducedCase } from "@/features/cases/reducer";
import { askSheet, passSheet } from "@/features/cases/sheets";
import type { Idea, Route } from "@/features/company/types";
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
    const ownerIsMe = route.ownerSeatId && me.seatIds.includes(route.ownerSeatId);
    add(route.deputySeatId, t(ownerIsMe ? "shell.handDeputyYours" : "shell.handDeputy"));
  }
  routes.forEach((r) => add(r.ownerSeatId, r.owner.role + " · " + deptName(r.owner.dept)));
  return out;
}
/** The pass sheet's pseudo-option "Not mine"; a seat id is never this. */
const BACK = "back";
const UP = "__up__"; // the hand sheet's Send up option

/** What every model below reads: the open sheet with its text trimmed, the acts, and the line shown once it is done. */
function useSheetParts(sheet: Sheet) {
  const { seed, S, deptName, flag } = useWorkspace();
  const { me, role } = useViewer();
  const act = useAct();
  const { closeSheet, showToast, openSheet } = useShell();
  const t = useT();
  const done = (msg: string) => { closeSheet(); showToast(msg); };
  return { sheet, seed, S, deptName, flag, me, role, act, openSheet, t, done, text: (sheet.text || "").trim() };
}
type Parts = ReturnType<typeof useSheetParts>;

/** Send back (Paper "KEEP · Inbox idea · send back"): the raiser gets the reason, may change the idea and send it again; done steps stay. */
function askModel({ t, text, act, done, flag, openSheet }: Parts, c: ReducedCase): Model {
  const ok = text.length >= 4;
  // From the second question on: several questions are a discussion.
  const discuss = askSheet(c, { discussion: flag("discussion") }).discussFirst;
  return {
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
}

function replyModel({ t, text, act, done }: Parts, c: ReducedCase, question: NonNullable<ReducedCase["question"]>): Model {
  const ok = text.length >= 2, qBy = question.by;
  return {
    eyebrow: t("shell.replyEyebrow", { by: qBy }), title: t("shell.replyTitle", { text: question.text || t("shell.replyOneQuestion") }),
    sub: t("shell.replySub", { by: qBy }),
    textLabel: t("shell.yourAnswer"), placeholder: t("shell.replyPlaceholder"),
    ok, primaryLabel: ok ? t("shell.replySend") : t("shell.replyType"), primaryKind: "accent",
    onConfirm: () => { if (!ok) return; act.answer(c.id, text); done(t("shell.replyDone", { by: qBy })); },
  };
}

type Pass = ReturnType<typeof passSheet>;

/** After two passes by people: no seat list, it goes to the seat above the desk (the server sets the seat). */
function sendUpModel({ t, act, done }: Parts, c: ReducedCase, pass: Pass): Model {
  return {
    eyebrow: t("shell.handUpEyebrow"), title: "", sub: t("shell.handUpSub", { from: c.from }),
    extra: (
      <div className={styles.hint} data-testid="hand-up-line">{pass.up?.label ? t("shell.handUpTo", { name: pass.up.label }) : t("shell.handUpAbove")}</div>
    ),
    textLabel: t("shell.handWhy"), placeholder: t("shell.handUpPlaceholder"),
    ok: pass.ok, primaryLabel: pass.ok ? t("shell.handSendUp") : t("shell.handSayWhy"), primaryKind: "accent",
    onConfirm: () => {
      const payload = pass.payload();
      if (!payload) return;
      act.pass(c.id, payload); done(t("shell.handDoneUp", { from: c.from }));
    },
  };
}

/** The pass sheet's list: back to who passed it on, up to the seat above, then the seats it can be handed to. */
function handOptions({ t }: Parts, pass: Pass, seats: Option[]): Option[] {
  const { notMine, upChoice } = pass;
  return [
    ...(notMine ? [{ id: BACK, label: t("shell.handNotMine"), sub: t("shell.handNotMineSub", { from: notMine.from }) }] : []),
    // Send up (Paper "Inbox · Pass on dialog"): to the seat above the desk, for when it is bigger than the team.
    ...(upChoice ? [{ id: UP, label: t("shell.handUpOption", { name: upChoice.label }), sub: t("shell.handUpOptionSub") }] : []),
    ...seats,
  ];
}

/** The words of the pass by where it goes: a seat, back to who passed it on, or up. */
const PASS_WORDS = {
  pass: { button: "shell.handPassTo", done: "shell.handDone" },
  back: { button: "shell.handSendBack", done: "shell.handDoneBack" },
  up: { button: "shell.handSendUp", done: "shell.handDoneUp" },
} as const;

/** A pass needs a reason: the person receiving it and the one who raised it both read it. */
function handModel(parts: Parts, c: ReducedCase): Model {
  const { t, text, sheet: { picked }, seed, S, me, role, deptName, act, done } = parts;
  const input = { seatId: picked === BACK || picked === UP ? null : picked, back: picked === BACK, up: picked === UP, why: text };
  const pass = passSheet(c, me, role === "manager", S.day, { seats: seed.seats, routes: seed.routes, roles: seed.roles }, input);
  if (pass.mode === "up" && picked !== UP) return sendUpModel(parts, c, pass);
  const seats = handCandidates(c.route, seed.routes, seed.seats, me, t, deptName);
  const name = (picked === BACK ? pass.notMine?.from : picked === UP ? pass.upChoice?.label : seats.find((x) => x.id === picked)?.label) ?? "";
  const words = PASS_WORDS[pass.mode];
  const todo = !picked ? t("shell.handPick") : text.length < 8 ? t("shell.handSayWhy") : null;
  return {
    eyebrow: t("shell.handEyebrow"), title: "", sub: t("shell.handSub", { from: c.from }),
    options: handOptions(parts, pass, seats), textLabel: t("shell.handWhy"), placeholder: t("shell.handPlaceholder"),
    ok: pass.ok, primaryLabel: todo ?? t(words.button, { name }), primaryKind: "accent",
    onConfirm: () => {
      const payload = pass.payload();
      if (!payload) return;
      act.pass(c.id, payload); done(t(words.done, { name, from: c.from }));
    },
  };
}

/** Who can be put on an idea: its team, then the owners and deputies of the departments its problem is in, then the buddies; each once. */
function assignNames({ seed, S }: Parts, i: Idea): string[] {
  const p = S.problems.find((x) => x.id === i.problem);
  const owners = seed.routes.filter((r) => p && p.depts.includes(r.owner.dept)).flatMap((r) => [r.owner.name, r.deputy]);
  const names = [...i.team, ...owners, ...seed.buddies.map((b) => b.name)];
  return [...new Set(names.filter((n): n is string => !!n && n !== "—" && n !== "Anonymous"))];
}

/** The two yeses to an idea: money for one that has none, or the go. */
const ASSIGN_WORDS = {
  fund: {
    eyebrow: "shell.fundEyebrow", lead: "shell.fundLead", hint: "shell.fundPlaceholder", button: "shell.fundWith", done: "shell.fundDone",
  },
  approve: {
    eyebrow: "shell.approveEyebrow", lead: "shell.approveLead", hint: "shell.approvePlaceholder", button: "shell.approveWith",
    done: "shell.approveDone",
  },
} as const;

function assignModel(parts: Parts, i: Idea): Model {
  const { t, text, sheet: { people }, act, done } = parts;
  const move = i.status === "Unfunded" ? "fund" : "approve";
  const words = ASSIGN_WORDS[move];
  const n = people.length, ok = n > 0;
  return {
    eyebrow: t(words.eyebrow), title: i.title, sub: t(words.lead) + t("shell.assignSub"),
    peopleNames: assignNames(parts, i), textLabel: t("shell.assignTextLabel"), placeholder: t(words.hint),
    ok, primaryLabel: ok ? t(words.button, { count: n }) : t("shell.assignPickOne"), primaryKind: "accent",
    onConfirm: () => { if (!ok) return; act[move](i.id, people, text); done(t(words.done, { names: people.join(", "), count: n })); },
  };
}

function askIdeaModel({ t, text, act, done }: Parts, i: Idea): Model {
  const to = i.team[0] === "—" ? t("shell.theProposer") : i.team[0];
  const ok = text.length >= 4;
  return {
    eyebrow: t("shell.askIdeaEyebrow"), title: i.title, sub: t("shell.askIdeaSub", { to }),
    textLabel: t("shell.yourQuestion"), placeholder: t("shell.askIdeaPlaceholder"),
    ok, primaryLabel: ok ? t("shell.askIdeaSend", { to }) : t("shell.typeQuestion"), primaryKind: "primary",
    onConfirm: () => { if (!ok) return; act.askIdea(i.id, text); done(t("shell.askIdeaDone", { title: i.title, to })); },
  };
}

/** The model of a kind that acts on a case, or on an idea; null when what it is about is gone. */
function modelOf(parts: Parts, c: ReducedCase | undefined, i: Idea | undefined): Model | null {
  const { kind } = parts.sheet;
  if (c && kind === "ask") return askModel(parts, c);
  if (c?.question && kind === "reply") return replyModel(parts, c, c.question);
  if (c && kind === "hand") return handModel(parts, c);
  if (i && kind === "assign") return assignModel(parts, i);
  if (i && kind === "askIdea") return askIdeaModel(parts, i);
  return null;
}

function OpenSheet({ sheet }: { sheet: Sheet }) {
  const parts = useSheetParts(sheet);
  const c = parts.S.cases.find((x) => x.id === sheet.id);
  if (sheet.kind === "no" && c) return <NoSheet key={c.id} c={c} />;
  const m = modelOf(parts, c, parts.S.ideas.find((x) => x.id === sheet.id));
  return m && <ModelSheet m={m} />;
}

export function InputSheet() {
  const sheet = useSheet();
  if (!sheet) return null;
  // The discussion stage and the yes that opens a project have sheets of their own.
  if ((LOOP_SHEETS as readonly string[]).includes(sheet.kind)) return <LoopSheet />;
  return <OpenSheet sheet={sheet} />;
}
