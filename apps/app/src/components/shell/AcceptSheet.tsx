"use client";
import Link from "next/link";
import { useState } from "react";
import { useAct, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { Btn } from "@/components/dashboard/shared/primitives";
import { peopleOf } from "@/components/workspace/viewer";
import { yesSheetModel, type YesSheetModel } from "@/features/cases/yes-sheet";
import type { ReducedCase } from "@/features/cases/reducer";
import { missingRuleApprovals, onStepsWay } from "@/features/cases/rule-steps";
import { yesBlockedBy } from "@/features/cases/steps";
import { RAISER_NOTE_MAX } from "@/features/cases/events/case";
import { joinableProjects, projectById, projectLabel } from "@/features/projects/selectors";
import { useFormat, useLocale, useT } from "@/i18n/client";
import { Fold } from "@/components/ui/elements";
import { Frame } from "./Frame";
import base from "./InputSheet.module.css";
import styles from "./LoopSheets.module.css";

const FIELD = `nh-input nh-select ${styles.field}`;
/** Once the yes is sent: the project it opened, or joined. */
type Opened = { id: string; joined: boolean };

// ── Yes, do it ──
// The yes asks one thing, who sets it up (decision of 10 Nov); the facts the yes depends on stay in view, the choices fold behind More.
export function AcceptSheet({ c }: { c: ReducedCase }) {
  const { S, seed, demo } = useWorkspace();
  const { actor, actorUserId } = useViewer();
  const act = useAct();
  const { closeSheet, showToast } = useShell();
  const t = useT();
  const fmt = useFormat();
  const locale = useLocale();
  const people = peopleOf(seed.seats);
  const [leadId, setLeadId] = useState(actorUserId ?? people[0]?.userId ?? "");
  const lead = people.find((p) => p.userId === leadId);
  // A new draft, or an open project the decider leads or is on the team of.
  const joinable = joinableProjects(S.projects, actorUserId, demo);
  const [join, setJoin] = useState("");
  const [note, setNote] = useState("");
  const [opened, setOpened] = useState<Opened | null>(null);
  // Approvals: where rules apply the yes waits for them and the plain yes is not offered; the desk may add roles that must approve.
  const [byHand, setByHand] = useState<string[]>([]);
  const joined = joinable.find((x) => x.id === join);
  const model = yesSheetModel(c, S, byHand, joined ? { projectId: joined.id, title: joined.title } : null, locale, { seats: S.seats, deciderUserId: actorUserId, raiserUserId: c.fromUserId });
  // The steps before the yes (30 Nov 2026): on a new idea the yes comes last, once every step is done and the rules' approvals are steps;
  // 'Yes, if approved' and approvers added here belong to old ideas only.
  const stepsWay = onStepsWay(c);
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
  if (opened) return <ProjectOpened c={c} opened={opened} lead={lead?.name ?? ""} />;
  return (
    <Frame label={t("shell.acceptLabel")} actions={<>
      {stepsWay ? <YesAfterSteps c={c} named={!!lead} onYes={confirm} />
        : <YesByRules model={model} named={!!lead} byHand={byHand.length > 0} onYes={confirm} onProvisional={confirmProvisional} />}
      <Btn fixed onClick={closeSheet}>{t("shell.cancel")}</Btn>
    </>}>
      <LeadField c={c} people={people} leadId={leadId} onLead={setLeadId} />
      {stepsWay ? <OwedApprovals c={c} /> : <ApproversNeeded model={model} />}
      <Fold summary={t("shell.acceptMore")} name="accept-more">
        {joinable.length > 0 && (
          <>
            <label className={base.textLabel} htmlFor="accept-join">{t("shell.acceptJoin")}</label>
            <select id="accept-join" className={FIELD} value={join} onChange={(e) => setJoin(e.target.value)}>
              <option value="">{t("shell.acceptJoinNew")}</option>
              {joinable.map((p) => <option key={p.id} value={p.id}>{t("shell.acceptJoinTo", { name: projectLabel(p), title: p.title })}</option>)}
            </select>
          </>
        )}
        {!stepsWay && <AddedApprovers c={c} model={model} byHand={byHand} onByHand={setByHand} />}
        <label className={base.textLabel} htmlFor="accept-note">{t("shell.acceptNote")}</label>
        <input id="accept-note" className={`nh-input ${styles.field}`} value={note} onChange={(e) => setNote(e.target.value.slice(0, RAISER_NOTE_MAX))}
          maxLength={RAISER_NOTE_MAX} placeholder={t("shell.acceptNotePlaceholder")} />
      </Fold>
    </Frame>
  );
}

/** The yes is sent: the way to the project. */
function ProjectOpened({ c, opened, lead }: { c: ReducedCase; opened: Opened; lead: string }) {
  const { S, href } = useWorkspace();
  const { closeSheet } = useShell();
  const t = useT();
  const p = projectById(S, opened.id);
  const name = p ? projectLabel(p) : t("shell.acceptTheProject");
  return (
    <Frame label={t("shell.acceptLabel")} heading={t(opened.joined ? "shell.acceptIsJoined" : "shell.acceptIsOpen", { name })} sub={t("shell.acceptOpenSub", { title: p?.title ?? c.title, lead })}
      actions={<><Link href={href("/projects/" + opened.id)} className={styles.go} onClick={closeSheet}>{t("shell.acceptOpen", { name })}</Link><Btn fixed onClick={closeSheet}>{t("shell.done")}</Btn></>} />
  );
}

/** The yes of a new idea: it waits for its steps and for the approvals the rules ask for, and says for which. */
function YesAfterSteps({ c, named, onYes }: { c: ReducedCase; named: boolean; onYes: () => void }) {
  const { S } = useWorkspace();
  const t = useT();
  const blocked = yesBlockedBy(c);
  const waits = !named ? "shell.acceptName" : blocked === "no" ? "shell.acceptStepNo" : blocked === "open" ? "shell.acceptStepsOpen"
    : missingRuleApprovals(c, S).length > 0 ? "shell.acceptRulesOwed" : null;
  return <Btn kind={waits ? "disabled" : "accent"} onClick={onYes}>{t(waits ?? "shell.acceptSend")}</Btn>;
}

/** The yes of an old idea: the plain one where no rule asks for an approval, and 'Yes, if approved'. */
function YesByRules({ model, named, byHand, onYes, onProvisional }: {
  model: YesSheetModel; named: boolean; byHand: boolean; onYes: () => void; onProvisional: () => void;
}) {
  const t = useT();
  const only = model.onlyIfApproved;
  const provisional = !named || !model.provisional ? "disabled" : only ? "accent" : "muted";
  return (
    <>
      {!only && <Btn kind={named ? "accent" : "disabled"} onClick={onYes}>{t(named ? "shell.acceptSend" : "shell.acceptName")}</Btn>}
      {(only || byHand) && <Btn kind={provisional} onClick={onProvisional}>{t(named ? "approvals.yesIfApproved" : "shell.acceptName")}</Btn>}
    </>
  );
}

/** Who sets it up: the decider first, then the route's owner and deputy, then the rest of the directory. The value is a user id; the names only
 *  label the options. */
function LeadField({ c, people, leadId, onLead }: { c: ReducedCase; people: ReturnType<typeof peopleOf>; leadId: string; onLead: (userId: string) => void }) {
  const { seed } = useWorkspace();
  const { actorUserId } = useViewer();
  const t = useT();
  const seatUser = (seatId: string | null | undefined) => seed.seats.find((s) => s.id === seatId)?.userId ?? null;
  const first = [actorUserId, seatUser(c.route?.ownerSeatId), seatUser(c.route?.deputySeatId)];
  const order = [...new Set([...first, ...people.map((p) => p.userId)])].flatMap((id) => people.find((p) => p.userId === id) ?? []);
  const roleOf = (id: string, name: string) => (id === actorUserId ? t("shell.acceptYou") : seed.people.find((p) => p.name === name)?.role ?? "");
  return (
    <>
      <label className={base.textLabel} htmlFor="accept-lead">{t("shell.acceptLead")}</label>
      <select id="accept-lead" className={FIELD} value={leadId} onChange={(e) => onLead(e.target.value)}>
        {order.map((p) => <option key={p.userId} value={p.userId}>{[p.name, roleOf(p.userId, p.name)].filter(Boolean).join(" · ")}</option>)}
      </select>
      {leadId !== actorUserId && <div className={styles.none}>{t("shell.acceptLeadHint")}</div>}
    </>
  );
}

/** The approvals the rules ask for that are not steps yet, and one button that adds them. */
function OwedApprovals({ c }: { c: ReducedCase }) {
  const { S } = useWorkspace();
  const act = useAct();
  const t = useT();
  const owed = missingRuleApprovals(c, S);
  if (owed.length === 0) return null;
  const add = () => {
    for (const a of owed) act.addStep(c.id, { stepKind: "approval", toUserId: a.userId, to: a.name, ...(a.amountEur !== null ? { amountEur: a.amountEur } : {}) });
  };
  return (
    <div className={styles.approvers} data-testid="yes-rules-owed">
      <div className={styles.none}>{t("shell.acceptRulesAsk", { list: owed.map((a) => a.name).join(", ") })}</div>
      <Btn kind="muted" onClick={add}>{t("shell.acceptRulesAdd")}</Btn>
    </div>
  );
}

function ApproversNeeded({ model }: { model: YesSheetModel }) {
  const t = useT();
  return (
    <>
      {model.onlyIfApproved && <div className={styles.none} data-testid="yes-only-if-approved">{t("approvals.onlyIfApproved")}</div>}
      {model.approvers.length > 0 && (
        <div className={styles.approvers} data-testid="yes-approvers">
          <div className={styles.none}>{t("approvals.approversNeeded", { list: model.approvers.map((a) => a.label).join(", ") })}</div>
          {model.noBudgetCheck && <div className={styles.none}>{t("approvals.noBudgetCheck")}</div>}
          {model.joinLine && <div className={styles.none}>{model.joinLine}</div>}
        </div>
      )}
    </>
  );
}

/** The roles the desk adds that must approve: a chip each, and the picker of the rest. */
function AddedApprovers({ c, model, byHand, onByHand }: { c: ReducedCase; model: YesSheetModel; byHand: string[]; onByHand: (roleIds: string[]) => void }) {
  const { S } = useWorkspace();
  const t = useT();
  const { roles } = S.approvals;
  const addable = roles.filter((r) => r.id !== c.assigneeRoleId && !byHand.includes(r.id) && !model.approvers.some((a) => a.roleId === r.id));
  return (
    <>
      {byHand.length > 0 && (
        <div className={styles.points} aria-label={t("approvals.addApprover")}>
          {byHand.map((id) => (
            <button key={id} type="button" className={styles.point} data-on="true" onClick={() => onByHand(byHand.filter((x) => x !== id))}>
              {roles.find((r) => r.id === id)?.title ?? id} ×
            </button>
          ))}
        </div>
      )}
      {addable.length > 0 && (
        <>
          <label className={base.textLabel} htmlFor="accept-approver">{t("approvals.addApprover")}</label>
          <select id="accept-approver" className={FIELD} value="" onChange={(e) => { if (e.target.value) onByHand([...byHand, e.target.value]); }}>
            <option value="">—</option>
            {addable.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </select>
        </>
      )}
    </>
  );
}
