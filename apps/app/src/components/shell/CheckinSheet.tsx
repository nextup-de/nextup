"use client";
import { useEffect, useRef, useState } from "react";
import { useAct, useLook, useShell } from "@/components/workspace/contexts";
import { versionsOf } from "@/components/workspace/derive";
import { Btn } from "@/components/dashboard/shared/primitives";
import { roundState } from "@/features/cases/discussion";
import { checkinDraft } from "@/features/ideas/discussion";
import type { ReducedCase } from "@/features/cases/reducer";
import { commentsOn } from "@/features/cases/selectors";
import { checkinSheet } from "@/features/cases/sheets";
import { SCORE_LABELS } from "@/features/company/written-brief";
import { useT } from "@/i18n/client";
import { brainCheckinAction } from "@/server/actions/brain";
import { Frame } from "./Frame";
import { toggle } from "./pickList";
import base from "./InputSheet.module.css";
import styles from "./LoopSheets.module.css";

// ── Check in ──

export function CheckinSheet({ c }: { c: ReducedCase }) {
  const look = useLook();
  const { S, log, role, tenant, f } = look;
  const act = useAct();
  const { closeSheet, showToast } = useShell();
  const t = useT();
  const rs = roundState(c, S.rules, S.day);
  // The offline draft: new versions and comments since the last check-in, and the dials still weak.
  const [draft] = useState(() => {
    const versions = versionsOf(look, c);
    return checkinDraft(c, versions, commentsOn(log, c.id), versions[versions.length - 1].dials);
  });
  // One more round past the last needs a manager; after the discussion's last day nothing is added to it.
  const sheetFacts = checkinSheet(c, commentsOn(log, c.id), S.day);
  const lastDayPassed = !sheetFacts.roundAllowed;
  const blocked = (!!rs?.last && role !== "manager") || lastDayPassed;
  // Who gave no view yet: the role of their seat, else the name on it.
  const roleTitleOf = (roleId: string) => look.seed.roles?.find((r) => r.id === roleId)?.title;
  const noView = sheetFacts.noViewYet.map((u) => {
    const seat = look.seed.seats.find((x) => x.userId === u);
    return (seat && roleTitleOf(seat.roleId)) || seat?.label || u;
  });
  const [next, setNext] = useState<"round" | "decide">(blocked || !draft.open.length ? "decide" : "round");
  const [open, setOpen] = useState<string[]>(draft.open);
  const [note, setNote] = useState(draft.note);
  const [by, setBy] = useState<"offline" | "brain">("offline");
  const touched = useRef(false); // once the desk holder edits, a late brain draft never overwrites it
  const mark = () => { touched.current = true; };
  // The brain drafts it when the stack has one (null otherwise); the offline draft stands until then.
  useEffect(() => {
    let live = true;
    brainCheckinAction({ slug: tenant.slug, caseId: c.id, weak: draft.open }).then((p) => {
      if (!live || !p || touched.current) return;
      setOpen(p.open);
      setNote(p.note);
      setNext(p.next === "round" && blocked ? "decide" : p.next);
      setBy("brain");
    }).catch(() => {});
    return () => { live = false; };
  }, [tenant.slug, c.id, draft.open, blocked]);
  const ok = !!note.trim() && !(next === "round" && blocked);
  const confirm = () => {
    if (!ok) return;
    act.checkin(c.id, next, open, note.trim());
    closeSheet();
    showToast(next === "decide" ? t("shell.checkinSentDecide") : t("shell.checkinSentRound", { round: (rs?.round ?? 1) + 1, date: f(S.day + S.rules.discussEveryDays) }));
  };
  const points = [...SCORE_LABELS, ...open.filter((o) => !(SCORE_LABELS as readonly string[]).includes(o))];
  return (
    <Frame label={t("shell.checkinLabel")}
      sub={t("shell.checkinSub", { round: rs?.round ?? 1, rounds: S.rules.discussMaxRounds })}
      actions={<><Btn kind={ok ? "primary" : "disabled"} onClick={confirm}>{next === "decide" ? t("shell.checkinSendDecide") : t("shell.checkinSendRound")}</Btn><Btn fixed onClick={closeSheet}>{t("shell.cancel")}</Btn></>}>
      <div className={base.options}>
        <button type="button" className={base.option} data-on={next === "decide" ? "true" : undefined} onClick={() => { mark(); setNext("decide"); }}>
          <div className={base.optionLabel}>{t("shell.checkinReady")}</div>
          <div className={base.optionSub}>{t("shell.checkinReadySub")}</div>
        </button>
        {!lastDayPassed && (
          <button type="button" className={base.option} data-on={next === "round" ? "true" : undefined} onClick={() => { if (!blocked) { mark(); setNext("round"); } }} disabled={blocked} aria-disabled={blocked}>
            <div className={base.optionLabel}>{t("shell.checkinAnother")}</div>
            <div className={base.optionSub}>{blocked ? t("shell.checkinLastRound") : t("shell.checkinNextDue", { days: S.rules.discussEveryDays })}</div>
          </button>
        )}
      </div>
      {lastDayPassed && <div className={styles.none} data-testid="checkin-last-day">{t("shell.checkinLastDayPassed", { date: f(c.discussion?.lastDay ?? S.day) })}</div>}
      {noView.length > 0 && (
        <div className={styles.noView} data-testid="checkin-no-view">
          {noView.map((who) => <div key={who}>{t("shell.checkinNoViewYet", { who })}</div>)}
        </div>
      )}
      <div className={base.textLabel}>{t("shell.checkinStillOpen")}</div>
      <div className={styles.points}>
        {points.map((p) => {
          const on = open.includes(p);
          return <button key={p} type="button" className={styles.point} data-on={on ? "true" : undefined} aria-pressed={on} onClick={() => { mark(); setOpen((o) => toggle(o, p)); }}>{p}</button>;
        })}
      </div>
      <div className={base.textLabel}>{t("shell.checkinNote")}</div>
      <textarea className={`${base.textarea} ${styles.draft}`} value={note} onChange={(e) => { mark(); setNote(e.target.value); }} rows={6} aria-label={t("shell.checkinNote")} />
      <div className={styles.none}>{by === "brain" ? t("shell.checkinDraftBrain") : t("shell.checkinDraftOffline")}</div>
    </Frame>
  );
}
