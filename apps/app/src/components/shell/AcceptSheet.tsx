"use client";
import Link from "next/link";
import { useState } from "react";
import { useAct, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { Btn } from "@/components/dashboard/shared/primitives";
import { peopleOf } from "@/components/workspace/viewer";
import { yesSheetModel } from "@/features/approvals/yes-sheet";
import type { ReducedCase } from "@/features/cases/reducer";
import { missingRuleApprovals, onStepsWay } from "@/features/cases/rule-steps";
import { yesBlockedBy } from "@/features/cases/steps";
import { joinableProjects } from "@/features/projects/accept";
import { RAISER_NOTE_MAX } from "@/features/cases/events/case";
import { projectById, projectLabel } from "@/features/projects/selectors";
import { useFormat, useLocale, useT } from "@/i18n/client";
import { Fold } from "@/components/ui/elements";
import { Frame } from "./Frame";
import base from "./InputSheet.module.css";
import styles from "./LoopSheets.module.css";

// ── Yes, do it ──

export function AcceptSheet({ c }: { c: ReducedCase }) {
  const { S, seed, demo, href } = useWorkspace();
  const { actor, actorUserId } = useViewer();
  const act = useAct();
  const { closeSheet, showToast } = useShell();
  const t = useT();
  const fmt = useFormat();
  const locale = useLocale();
  // The one who sets it up is a user id; the names only label the options.
  const people = peopleOf(seed.seats);
  const seatUser = (seatId: string | null | undefined) => seed.seats.find((s) => s.id === seatId)?.userId ?? null;
  const [leadId, setLeadId] = useState(actorUserId ?? people[0]?.userId ?? "");
  const lead = people.find((p) => p.userId === leadId);
  // A new draft, or an open project the decider leads or is on the team of.
  const joinable = joinableProjects(S.projects, actorUserId, demo);
  const [join, setJoin] = useState("");
  const [note, setNote] = useState("");
  const [opened, setOpened] = useState<{ id: string; joined: boolean } | null>(null); // the project id, once the yes is sent
  // Approvals: where rules apply the yes waits for them and the plain yes is not offered; the desk may add roles that must approve.
  const [byHand, setByHand] = useState<string[]>([]);
  const joined = joinable.find((x) => x.id === join);
  const model = yesSheetModel(c, S, byHand, joined ? { projectId: joined.id, title: joined.title } : null, locale, { seats: S.seats, deciderUserId: actorUserId, raiserUserId: c.fromUserId });
  const addable = S.approvals.roles.filter((r) => r.id !== c.assigneeRoleId && !byHand.includes(r.id) && !model.approvers.some((a) => a.roleId === r.id));
  const roleName = (id: string) => S.approvals.roles.find((r) => r.id === id)?.title ?? id;
  // The steps before the yes (30 Nov 2026): on a new idea the yes comes last, once every step is done and the rules' approvals are steps;
  // 'Yes, if approved' and approvers added here belong to old ideas only.
  const stepsWay = onStepsWay(c);
  const owed = stepsWay ? missingRuleApprovals(c, S) : [];
  const blocked = stepsWay ? yesBlockedBy(c) : null;
  const ok = !!lead && owed.length === 0 && blocked === null;
  const addOwed = () => { for (const a of owed) act.addStep(c.id, { stepKind: "approval", toUserId: a.userId, to: a.name, ...(a.amountEur !== null ? { amountEur: a.amountEur } : {}) }); };
  // The decider first, then the route's owner and deputy, then the rest of the directory.
  const first = [actorUserId, seatUser(c.route?.ownerSeatId), seatUser(c.route?.deputySeatId)].filter((x): x is string => x !== null && people.some((p) => p.userId === x));
  const order = [...new Set([...first, ...people.map((p) => p.userId)])];
  const roleOf = (id: string, name: string) => (id === actorUserId ? t("shell.acceptYou") : seed.people.find((p) => p.name === name)?.role ?? "");
  const confirm = () => {
    if (!lead || opened) return;
    const id = act.accept(c.id, { lead: { userId: lead.userId, name: lead.name }, join: join || undefined, raiserNote: note });
    setOpened({ id, joined: join !== "" });
    showToast(t(join ? "shell.acceptDoneJoin" : "shell.acceptDone", { days: fmt.days(c.clock), from: c.from }));
  };
  // 'Yes, if approved': one case.provisional; the server computes the steps and keeps only the roles added by hand. The approvers vote at once
  // and the draft opens only with the last yes (decisions A to D, 16 Nov 2026), so there is no project to open yet: the sheet closes.
  const confirmProvisional = () => {
    if (!lead || opened || !model.provisional) return;
    const payload = model.payload({ decider: { userId: actorUserId, name: actor }, lead: { userId: lead.userId, name: lead.name }, raiserNote: note });
    act.provisional(c.id, payload);
    closeSheet();
    showToast(t("approvals.yesIfApproved"));
  };
  if (opened) {
    const p = projectById(S, opened.id);
    const name = p ? projectLabel(p) : t("shell.acceptTheProject");
    return (
      <Frame label={t("shell.acceptLabel")} heading={t(opened.joined ? "shell.acceptIsJoined" : "shell.acceptIsOpen", { name })} sub={t("shell.acceptOpenSub", { title: p?.title ?? c.title, lead: lead?.name ?? "" })}
        actions={<><Link href={href("/projects/" + opened.id)} className={styles.go} onClick={closeSheet}>{t("shell.acceptOpen", { name })}</Link><Btn fixed onClick={closeSheet}>{t("shell.done")}</Btn></>} />
    );
  }
  return (
    // The yes asks one thing, who sets it up (decision of 10 Nov); the facts the yes depends on stay in view, the choices fold behind More.
    <Frame label={t("shell.acceptLabel")}
      actions={<>
        {(stepsWay || !model.onlyIfApproved) && <Btn kind={ok ? "accent" : "disabled"} onClick={confirm}>{ok ? t("shell.acceptSend") : lead ? t(blocked === "no" ? "shell.acceptStepNo" : blocked === "open" ? "shell.acceptStepsOpen" : "shell.acceptRulesOwed") : t("shell.acceptName")}</Btn>}
        {!stepsWay && (model.onlyIfApproved || byHand.length > 0) && <Btn kind={ok && model.provisional ? (model.onlyIfApproved ? "accent" : "muted") : "disabled"} onClick={confirmProvisional}>{ok ? t("approvals.yesIfApproved") : t("shell.acceptName")}</Btn>}
        <Btn fixed onClick={closeSheet}>{t("shell.cancel")}</Btn>
      </>}>
      <label className={base.textLabel} htmlFor="accept-lead">{t("shell.acceptLead")}</label>
      <select id="accept-lead" className={`nh-input nh-select ${styles.field}`} value={leadId} onChange={(e) => setLeadId(e.target.value)}>
        {order.map((id) => { const p = people.find((x) => x.userId === id)!; return <option key={id} value={id}>{p.name}{roleOf(id, p.name) ? " · " + roleOf(id, p.name) : ""}</option>; })}
      </select>
      {leadId !== actorUserId && <div className={styles.none}>{t("shell.acceptLeadHint")}</div>}
      {stepsWay && owed.length > 0 && (
        <div className={styles.approvers} data-testid="yes-rules-owed">
          <div className={styles.none}>{t("shell.acceptRulesAsk", { list: owed.map((a) => a.name).join(", ") })}</div>
          <Btn kind="muted" onClick={addOwed}>{t("shell.acceptRulesAdd")}</Btn>
        </div>
      )}
      {!stepsWay && model.onlyIfApproved && <div className={styles.none} data-testid="yes-only-if-approved">{t("approvals.onlyIfApproved")}</div>}
      {!stepsWay && model.approvers.length > 0 && (
        <div className={styles.approvers} data-testid="yes-approvers">
          <div className={styles.none}>{t("approvals.approversNeeded", { list: model.approvers.map((a) => a.label).join(", ") })}</div>
          {model.noBudgetCheck && <div className={styles.none}>{t("approvals.noBudgetCheck")}</div>}
          {model.joinLine && <div className={styles.none}>{model.joinLine}</div>}
        </div>
      )}
      <Fold summary={t("shell.acceptMore")} name="accept-more">
      {joinable.length > 0 && (
        <>
          <label className={base.textLabel} htmlFor="accept-join">{t("shell.acceptJoin")}</label>
          <select id="accept-join" className={`nh-input nh-select ${styles.field}`} value={join} onChange={(e) => setJoin(e.target.value)}>
            <option value="">{t("shell.acceptJoinNew")}</option>
            {joinable.map((p) => <option key={p.id} value={p.id}>{t("shell.acceptJoinTo", { name: projectLabel(p), title: p.title })}</option>)}
          </select>
        </>
      )}
      {!stepsWay && byHand.length > 0 && (
        <div className={styles.points} aria-label={t("approvals.addApprover")}>
          {byHand.map((id) => <button key={id} type="button" className={styles.point} data-on="true" onClick={() => setByHand(byHand.filter((x) => x !== id))}>{roleName(id)} ×</button>)}
        </div>
      )}
      {!stepsWay && addable.length > 0 && (
        <>
          <label className={base.textLabel} htmlFor="accept-approver">{t("approvals.addApprover")}</label>
          <select id="accept-approver" className={`nh-input nh-select ${styles.field}`} value="" onChange={(e) => { if (e.target.value) setByHand([...byHand, e.target.value]); }}>
            <option value="">—</option>
            {addable.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </select>
        </>
      )}
      <label className={base.textLabel} htmlFor="accept-note">{t("shell.acceptNote")}</label>
      <input id="accept-note" className={`nh-input ${styles.field}`} value={note} onChange={(e) => setNote(e.target.value.slice(0, RAISER_NOTE_MAX))} maxLength={RAISER_NOTE_MAX} placeholder={t("shell.acceptNotePlaceholder")} />
      </Fold>
    </Frame>
  );
}
